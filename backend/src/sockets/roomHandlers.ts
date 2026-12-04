import { Server, Socket } from "socket.io";
import { pgPool, redis } from "../config/clients";
import {
  advanceToNextSong,
  cancelReservation,
  castVoteSkip,
  getRoomSnapshot,
  reserveSong,
  setPlaybackState,
} from "../services/queueService";
import {
  normalizeRoomCode,
  roomSkipVotesKey,
  roomStateKey,
  verifyRoom,
} from "../services/roomService";

const ROOM_TTL_SECONDS = 60 * 60 * 24;
const ALLOWED_FX = new Set(["applause", "cheer", "airhorn"]);

export interface JoinRoomPayload {
  room_code: string;
  user_name?: string;
  guest_id?: string;
  role?: "guest" | "host";
  host_token?: string;
}

interface ReserveSongPayload {
  room_code: string;
  song_id: number;
  singer?: string;
  guest_id: string;
}

interface CancelReservationPayload {
  room_code: string;
  queue_id: string;
  guest_id?: string;
  host_token?: string;
}

interface HostActionPayload {
  room_code: string;
  host_token: string;
  action: "play" | "pause" | "next";
}

interface VoteSkipPayload {
  room_code: string;
  guest_id: string;
}

interface TriggerFxPayload {
  room_code: string;
  effect: string;
}

interface SocketSessionData {
  roomCode?: string;
  role?: "guest" | "host";
  userName?: string;
  guestId?: string;
}

async function validateHostToken(
  roomCode: string,
  hostToken: string
): Promise<boolean> {
  if (!hostToken) return false;

  const stateKey = roomStateKey(roomCode);
  const cachedToken = await redis.hget(stateKey, "host_token");
  if (cachedToken) {
    return cachedToken === hostToken;
  }

  // Fallback to PostgreSQL if Redis state expired or restarted, then re-warm Redis
  const result = await pgPool.query<{ host_token: string }>(
    `SELECT host_token FROM rooms WHERE room_code = $1 AND is_active = TRUE`,
    [roomCode]
  );
  const dbToken = result.rows[0]?.host_token;
  if (!dbToken || dbToken !== hostToken) {
    return false;
  }

  await redis
    .multi()
    .hset(stateKey, {
      current_song: "null",
      is_playing: "false",
      active_users: "0",
      host_token: dbToken,
    })
    .expire(stateKey, ROOM_TTL_SECONDS)
    .exec();

  return true;
}

function getRoomActiveUserCount(io: Server, roomCode: string): number {
  return io.sockets.adapter.rooms.get(roomCode)?.size ?? 0;
}

export function registerRoomHandlers(io: Server): void {
  io.on("connection", (socket: Socket) => {
    console.log(`[socket] connected: ${socket.id}`);

    socket.on("join_room", async (payload: JoinRoomPayload) => {
      try {
        const roomCode = normalizeRoomCode(payload?.room_code ?? "");
        const role = payload?.role === "host" ? "host" : "guest";
        const userName = payload?.user_name?.trim().slice(0, 100) || "Guest";
        const guestId = payload?.guest_id?.trim() || "";

        if (!roomCode) {
          socket.emit("room_error", { message: "room_code is required" });
          return;
        }

        const room = await verifyRoom(roomCode);
        if (!room) {
          socket.emit("room_error", { message: "Room not found or inactive" });
          return;
        }

        if (role === "host") {
          const isValidHost = await validateHostToken(
            roomCode,
            payload?.host_token ?? ""
          );
          if (!isValidHost) {
            socket.emit("room_error", { message: "Invalid host_token" });
            return;
          }
          await socket.join(`${roomCode}:host`);
        } else if (!guestId) {
          socket.emit("room_error", { message: "guest_id is required for guests" });
          return;
        }

        await socket.join(roomCode);

        const session = socket.data as SocketSessionData;
        session.roomCode = roomCode;
        session.role = role;
        session.userName = userName;
        session.guestId = guestId;

        const activeUsers = getRoomActiveUserCount(io, roomCode);
        const stateKey = roomStateKey(roomCode);

        await redis
          .multi()
          .hset(stateKey, "active_users", String(activeUsers))
          .expire(stateKey, ROOM_TTL_SECONDS)
          .exec();

        const snapshot = await getRoomSnapshot(roomCode);

        // Send full snapshot to the device that just joined
        socket.emit("room_sync", {
          room_code: roomCode,
          current_song: snapshot.current_song,
          is_playing: snapshot.is_playing,
          queue: snapshot.queue,
          active_users: activeUsers,
          skip_count: snapshot.skip_count,
        });

        // Notify everyone in the room of updated user count
        io.to(roomCode).emit("room_stats", {
          active_users: activeUsers,
          skip_count: snapshot.skip_count,
        });

        console.log(
          `[socket] ${role} "${userName}" joined ${roomCode} (${activeUsers} active)`
        );
      } catch (err) {
        console.error("[socket] join_room error:", (err as Error).message);
        socket.emit("room_error", { message: "Failed to join room" });
      }
    });

    socket.on("reserve_song", async (payload: ReserveSongPayload) => {
      try {
        const session = socket.data as SocketSessionData;
        const roomCode = normalizeRoomCode(
          payload?.room_code || session.roomCode || ""
        );
        const songId = Number(payload?.song_id);
        const singer = payload?.singer || session.userName || "Guest";
        const guestId = payload?.guest_id || session.guestId || "";

        if (!roomCode || !Number.isInteger(songId) || songId <= 0) {
          socket.emit("room_error", {
            message: "Valid room_code and song_id are required",
          });
          return;
        }

        const result = await reserveSong(roomCode, songId, singer, guestId);

        if (result.startedNow) {
          const activeUsers = getRoomActiveUserCount(io, roomCode);
          io.to(roomCode).emit("now_playing", {
            current_song: result.current_song,
            is_playing: result.is_playing,
          });
          io.to(roomCode).emit("room_stats", {
            active_users: activeUsers,
            skip_count: 0,
          });
        } else {
          io.to(roomCode).emit("queue_updated", {
            queue: result.queue,
          });
        }
      } catch (err) {
        console.error("[socket] reserve_song error:", (err as Error).message);
        socket.emit("room_error", {
          message: (err as Error).message || "Failed to reserve song",
        });
      }
    });

    socket.on(
      "cancel_reservation",
      async (payload: CancelReservationPayload) => {
        try {
          const session = socket.data as SocketSessionData;
          const roomCode = normalizeRoomCode(
            payload?.room_code || session.roomCode || ""
          );
          const queueId = payload?.queue_id?.trim() || "";
          const guestId = payload?.guest_id || session.guestId;

          if (!roomCode || !queueId) {
            socket.emit("room_error", {
              message: "room_code and queue_id are required",
            });
            return;
          }

          const isHost = payload?.host_token
            ? await validateHostToken(roomCode, payload.host_token)
            : false;

          const result = await cancelReservation(roomCode, queueId, {
            guestId,
            isHost,
          });

          if (!result.removed) {
            socket.emit("room_error", {
              message: result.reason || "Unable to cancel reservation",
            });
            return;
          }

          io.to(roomCode).emit("queue_updated", { queue: result.queue });
        } catch (err) {
          console.error(
            "[socket] cancel_reservation error:",
            (err as Error).message
          );
          socket.emit("room_error", { message: "Failed to cancel reservation" });
        }
      }
    );

    socket.on("host_action", async (payload: HostActionPayload) => {
      try {
        const session = socket.data as SocketSessionData;
        const roomCode = normalizeRoomCode(
          payload?.room_code || session.roomCode || ""
        );
        const isValidHost = await validateHostToken(
          roomCode,
          payload?.host_token ?? ""
        );

        if (!isValidHost) {
          socket.emit("room_error", {
            message: "Unauthorized: valid host_token required",
          });
          return;
        }

        if (payload.action === "next") {
          const nextState = await advanceToNextSong(roomCode);
          const activeUsers = getRoomActiveUserCount(io, roomCode);

          io.to(roomCode).emit("now_playing", {
            current_song: nextState.current_song,
            is_playing: nextState.is_playing,
          });
          io.to(roomCode).emit("queue_updated", { queue: nextState.queue });
          io.to(roomCode).emit("room_stats", {
            active_users: activeUsers,
            skip_count: 0,
          });
          return;
        }

        if (payload.action === "play" || payload.action === "pause") {
          const state = await setPlaybackState(
            roomCode,
            payload.action === "play"
          );
          io.to(roomCode).emit("now_playing", {
            current_song: state.current_song,
            is_playing: state.is_playing,
          });
          return;
        }

        socket.emit("room_error", { message: "Unsupported host_action" });
      } catch (err) {
        console.error("[socket] host_action error:", (err as Error).message);
        socket.emit("room_error", { message: "Failed to execute host_action" });
      }
    });

    socket.on("vote_skip", async (payload: VoteSkipPayload) => {
      try {
        const session = socket.data as SocketSessionData;
        const roomCode = normalizeRoomCode(
          payload?.room_code || session.roomCode || ""
        );
        const guestId = payload?.guest_id || session.guestId || "";

        if (!roomCode || !guestId) {
          socket.emit("room_error", {
            message: "room_code and guest_id are required",
          });
          return;
        }

        const activeUsers = getRoomActiveUserCount(io, roomCode);
        const result = await castVoteSkip(roomCode, guestId, activeUsers);

        if (result.skipped) {
          io.to(roomCode).emit("now_playing", {
            current_song: result.current_song ?? null,
            is_playing: Boolean(result.is_playing),
          });
          io.to(roomCode).emit("queue_updated", { queue: result.queue ?? [] });
          io.to(roomCode).emit("room_stats", {
            active_users: activeUsers,
            skip_count: 0,
            skip_threshold: result.threshold,
          });
        } else {
          io.to(roomCode).emit("room_stats", {
            active_users: activeUsers,
            skip_count: result.skip_count,
            skip_threshold: result.threshold,
          });
        }
      } catch (err) {
        console.error("[socket] vote_skip error:", (err as Error).message);
        socket.emit("room_error", { message: "Failed to process vote_skip" });
      }
    });

    socket.on("trigger_fx", (payload: TriggerFxPayload) => {
      const session = socket.data as SocketSessionData;
      const roomCode = normalizeRoomCode(
        payload?.room_code || session.roomCode || ""
      );
      const effect = payload?.effect?.trim().toLowerCase() || "";

      if (!roomCode || !ALLOWED_FX.has(effect)) {
        socket.emit("room_error", {
          message: "effect must be one of: applause, cheer, airhorn",
        });
        return;
      }

      // Send sound FX ONLY to the Host TV screen speakers
      io.to(`${roomCode}:host`).emit("play_sound_fx", { effect });
    });

    socket.on("disconnect", async () => {
      const session = socket.data as SocketSessionData;
      const roomCode = session.roomCode;
      if (!roomCode) {
        console.log(`[socket] disconnected: ${socket.id}`);
        return;
      }

      try {
        const activeUsers = getRoomActiveUserCount(io, roomCode);
        const stateKey = roomStateKey(roomCode);
        const skipCount = await redis.scard(roomSkipVotesKey(roomCode));

        await redis.hset(stateKey, "active_users", String(activeUsers));
        io.to(roomCode).emit("room_stats", {
          active_users: activeUsers,
          skip_count: skipCount,
        });

        console.log(
          `[socket] disconnected from ${roomCode} (${activeUsers} active)`
        );
      } catch (err) {
        console.error("[socket] disconnect error:", (err as Error).message);
      }
    });
  });
}
