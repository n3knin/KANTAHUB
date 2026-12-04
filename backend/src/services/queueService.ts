import crypto from "node:crypto";
import { pgPool, redis } from "../config/clients";
import {
  normalizeRoomCode,
  roomQueueKey,
  roomSkipVotesKey,
  roomStateKey,
} from "./roomService";
import { getSongById } from "./songService";

const ROOM_TTL_SECONDS = 60 * 60 * 24;

export interface QueuedSong {
  queue_id: string;
  song_id: number;
  title: string;
  artist: string;
  singer: string;
  guest_id: string;
  youtube_video_id: string;
  reserved_at: number;
}

export interface RoomSnapshot {
  current_song: QueuedSong | null;
  is_playing: boolean;
  queue: QueuedSong[];
  active_users: number;
  skip_count: number;
}

export async function getQueue(roomCode: string): Promise<QueuedSong[]> {
  const rawQueue = await redis.lrange(roomQueueKey(roomCode), 0, -1);
  return rawQueue.map((item) => JSON.parse(item) as QueuedSong);
}

export async function getSkipCount(rawRoomCode: string): Promise<number> {
  const code = normalizeRoomCode(rawRoomCode);
  return redis.scard(roomSkipVotesKey(code));
}

export async function getRoomSnapshot(roomCode: string): Promise<RoomSnapshot> {
  const code = normalizeRoomCode(roomCode);
  const [stateHash, queue, skipCount] = await Promise.all([
    redis.hgetall(roomStateKey(code)),
    getQueue(code),
    redis.scard(roomSkipVotesKey(code)),
  ]);

  const currentSong =
    stateHash.current_song && stateHash.current_song !== "null"
      ? (JSON.parse(stateHash.current_song) as QueuedSong)
      : null;

  return {
    current_song: currentSong,
    is_playing: stateHash.is_playing === "true",
    queue,
    active_users: Number(stateHash.active_users || 0),
    skip_count: skipCount,
  };
}

/**
 * Reserves a song in strict FIFO order.
 * If the Host TV is currently idle, starts playing immediately; otherwise RPUSHes to the back of Redis List.
 */
export async function reserveSong(
  rawRoomCode: string,
  songId: number,
  rawSinger: string,
  rawGuestId: string
): Promise<{
  startedNow: boolean;
  current_song: QueuedSong;
  is_playing: boolean;
  queue: QueuedSong[];
}> {
  const roomCode = normalizeRoomCode(rawRoomCode);
  const singer = rawSinger.trim().slice(0, 100) || "Guest";
  const guestId = rawGuestId.trim();

  if (!guestId) {
    throw new Error("guest_id is required to reserve a song");
  }

  const song = await getSongById(songId);
  if (!song) {
    throw new Error("Song not found");
  }

  const item: QueuedSong = {
    queue_id: crypto.randomUUID(),
    song_id: song.id,
    title: song.title,
    artist: song.artist,
    singer,
    guest_id: guestId,
    youtube_video_id: song.youtube_video_id,
    reserved_at: Date.now(),
  };

  const stateKey = roomStateKey(roomCode);
  const queueKey = roomQueueKey(roomCode);
  const skipKey = roomSkipVotesKey(roomCode);

  const currentRaw = await redis.hget(stateKey, "current_song");
  const isIdle = !currentRaw || currentRaw === "null";

  if (isIdle) {
    await redis
      .multi()
      .hset(stateKey, {
        current_song: JSON.stringify(item),
        is_playing: "true",
      })
      .del(skipKey)
      .expire(stateKey, ROOM_TTL_SECONDS)
      .exec();

    const queue = await getQueue(roomCode);
    return {
      startedNow: true,
      current_song: item,
      is_playing: true,
      queue,
    };
  }

  await redis
    .multi()
    .rpush(queueKey, JSON.stringify(item))
    .expire(queueKey, ROOM_TTL_SECONDS)
    .expire(stateKey, ROOM_TTL_SECONDS)
    .exec();

  const queue = await getQueue(roomCode);
  return {
    startedNow: false,
    current_song: JSON.parse(currentRaw) as QueuedSong,
    is_playing: (await redis.hget(stateKey, "is_playing")) === "true",
    queue,
  };
}

/**
 * Removes a queued reservation if owned by guestId or overridden by valid host.
 */
export async function cancelReservation(
  rawRoomCode: string,
  queueId: string,
  actor: { guestId?: string; isHost?: boolean }
): Promise<{ removed: boolean; reason?: string; queue: QueuedSong[] }> {
  const roomCode = normalizeRoomCode(rawRoomCode);
  const queueKey = roomQueueKey(roomCode);
  const rawQueue = await redis.lrange(queueKey, 0, -1);

  let matchedRaw: string | null = null;
  let matchedItem: QueuedSong | null = null;

  for (const raw of rawQueue) {
    const parsed = JSON.parse(raw) as QueuedSong;
    if (parsed.queue_id === queueId) {
      matchedRaw = raw;
      matchedItem = parsed;
      break;
    }
  }

  if (!matchedRaw || !matchedItem) {
    return {
      removed: false,
      reason: "Reservation not found in queue",
      queue: rawQueue.map((r) => JSON.parse(r) as QueuedSong),
    };
  }

  const isOwner = Boolean(actor.guestId && matchedItem.guest_id === actor.guestId);
  if (!actor.isHost && !isOwner) {
    return {
      removed: false,
      reason: "You can only cancel your own reservation",
      queue: rawQueue.map((r) => JSON.parse(r) as QueuedSong),
    };
  }

  await redis.lrem(queueKey, 1, matchedRaw);
  const updatedQueue = await getQueue(roomCode);
  if (updatedQueue.length > 0) {
    await redis.expire(queueKey, ROOM_TTL_SECONDS);
  }

  return { removed: true, queue: updatedQueue };
}

async function logSongHistory(
  roomCode: string,
  finished: QueuedSong
): Promise<void> {
  try {
    await pgPool.query(
      `INSERT INTO room_history (room_id, song_id, singer_name)
       SELECT id, $2, $3 FROM rooms WHERE room_code = $1`,
      [roomCode, finished.song_id, finished.singer]
    );
    await pgPool.query(
      `UPDATE songs SET play_count = play_count + 1 WHERE id = $1`,
      [finished.song_id]
    );
  } catch (err) {
    // Log without blocking real-time queue progression
    console.error("[history] failed to log room_history:", (err as Error).message);
  }
}

/**
 * Logs finished song to PostgreSQL room_history, LPOPs next song from Redis FIFO List,
 * updates room state, and clears skip votes.
 */
export async function advanceToNextSong(rawRoomCode: string): Promise<{
  current_song: QueuedSong | null;
  is_playing: boolean;
  queue: QueuedSong[];
  skip_count: number;
}> {
  const roomCode = normalizeRoomCode(rawRoomCode);
  const stateKey = roomStateKey(roomCode);
  const queueKey = roomQueueKey(roomCode);
  const skipKey = roomSkipVotesKey(roomCode);

  const currentRaw = await redis.hget(stateKey, "current_song");
  if (currentRaw && currentRaw !== "null") {
    const finished = JSON.parse(currentRaw) as QueuedSong;
    await logSongHistory(roomCode, finished);
  }

  const nextRaw = await redis.lpop(queueKey);
  const nextSong = nextRaw ? (JSON.parse(nextRaw) as QueuedSong) : null;

  await redis
    .multi()
    .hset(stateKey, {
      current_song: nextSong ? JSON.stringify(nextSong) : "null",
      is_playing: nextSong ? "true" : "false",
    })
    .del(skipKey)
    .expire(stateKey, ROOM_TTL_SECONDS)
    .exec();

  const queue = await getQueue(roomCode);
  return {
    current_song: nextSong,
    is_playing: Boolean(nextSong),
    queue,
    skip_count: 0,
  };
}

export async function setPlaybackState(
  rawRoomCode: string,
  isPlaying: boolean
): Promise<{ current_song: QueuedSong | null; is_playing: boolean }> {
  const roomCode = normalizeRoomCode(rawRoomCode);
  const stateKey = roomStateKey(roomCode);
  const currentRaw = await redis.hget(stateKey, "current_song");
  const currentSong =
    currentRaw && currentRaw !== "null"
      ? (JSON.parse(currentRaw) as QueuedSong)
      : null;

  const nextIsPlaying = currentSong ? isPlaying : false;

  await redis
    .multi()
    .hset(stateKey, "is_playing", nextIsPlaying ? "true" : "false")
    .expire(stateKey, ROOM_TTL_SECONDS)
    .exec();

  return { current_song: currentSong, is_playing: nextIsPlaying };
}

/**
 * Registers a unique skip vote using Redis SADD on persistent guest_id.
 * Auto-advances when skip votes reach majority of active guests (min 2 when 2+ guests are present).
 */
export async function castVoteSkip(
  rawRoomCode: string,
  rawGuestId: string,
  activeUsersInRoom: number
): Promise<{
  skipped: boolean;
  skip_count: number;
  threshold: number;
  current_song?: QueuedSong | null;
  is_playing?: boolean;
  queue?: QueuedSong[];
}> {
  const roomCode = normalizeRoomCode(rawRoomCode);
  const guestId = rawGuestId.trim();
  if (!guestId) {
    throw new Error("guest_id is required to vote_skip");
  }

  const stateKey = roomStateKey(roomCode);
  const currentRaw = await redis.hget(stateKey, "current_song");
  if (!currentRaw || currentRaw === "null") {
    return { skipped: false, skip_count: 0, threshold: 1 };
  }

  const skipKey = roomSkipVotesKey(roomCode);
  await redis
    .multi()
    .sadd(skipKey, guestId)
    .expire(skipKey, ROOM_TTL_SECONDS)
    .exec();

  const skipCount = await redis.scard(skipKey);
  // Exclude 1 Host TV socket when estimating connected phones (minimum 1)
  const estimatedGuests = Math.max(1, activeUsersInRoom - 1);
  const threshold =
    estimatedGuests === 1 ? 1 : Math.max(2, Math.ceil(estimatedGuests / 2));

  if (skipCount >= threshold) {
    const nextState = await advanceToNextSong(roomCode);
    return {
      skipped: true,
      skip_count: 0,
      threshold,
      current_song: nextState.current_song,
      is_playing: nextState.is_playing,
      queue: nextState.queue,
    };
  }

  return {
    skipped: false,
    skip_count: skipCount,
    threshold,
  };
}
