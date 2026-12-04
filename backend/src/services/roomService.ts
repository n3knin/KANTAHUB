import crypto from "node:crypto";
import { pgPool, redis } from "../config/clients";

const ROOM_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // avoids 0/O and 1/I confusion

export interface CreatedRoom {
  room_code: string;
  host_name: string;
  host_token: string;
  created_at: string;
}

export interface VerifiedRoom {
  room_code: string;
  host_name: string;
  is_active: boolean;
  created_at: string;
}

export function roomStateKey(roomCode: string): string {
  return `room:${roomCode}:state`;
}

export function roomQueueKey(roomCode: string): string {
  return `room:${roomCode}:queue`;
}

export function roomSkipVotesKey(roomCode: string): string {
  return `room:${roomCode}:skip_votes`;
}

export function normalizeRoomCode(rawCode: string): string {
  return rawCode.trim().toUpperCase();
}

function generateRoomCode(): string {
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `KTV-${suffix}`;
}

/**
 * Creates a new party room in PostgreSQL and initializes its live Redis state with a 24h TTL.
 */
export async function createRoom(hostName?: string): Promise<CreatedRoom> {
  const cleanHostName = hostName?.trim().slice(0, 100) || "Host";
  const hostToken = crypto.randomBytes(24).toString("hex");

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateRoomCode();
    try {
      const result = await pgPool.query<CreatedRoom>(
        `INSERT INTO rooms (room_code, host_name, host_token)
         VALUES ($1, $2, $3)
         RETURNING room_code, host_name, host_token, created_at`,
        [roomCode, cleanHostName, hostToken]
      );

      const created = result.rows[0];

      // Initialize live room state in Redis and apply 24h TTL
      const stateKey = roomStateKey(created.room_code);
      await redis
        .multi()
        .hset(stateKey, {
          current_song: "null",
          is_playing: "false",
          active_users: "0",
          host_token: created.host_token,
        })
        .expire(stateKey, ROOM_TTL_SECONDS)
        .exec();

      return created;
    } catch (err) {
      const pgCode = (err as { code?: string }).code;
      // 23505 = unique_violation on room_code; retry with a new random code
      if (pgCode === "23505" && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  throw new Error("Failed to generate a unique room code");
}

/**
 * Checks whether a room exists and is active. Never exposes host_token.
 */
export async function verifyRoom(rawCode: string): Promise<VerifiedRoom | null> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode) return null;

  const result = await pgPool.query<VerifiedRoom>(
    `SELECT room_code, host_name, is_active, created_at
     FROM rooms
     WHERE room_code = $1 AND is_active = TRUE`,
    [roomCode]
  );

  return result.rows[0] ?? null;
}

/**
 * Validates host_token against Redis (falling back to PostgreSQL if Redis expired/restarted).
 */
export async function validateHostToken(
  rawCode: string,
  hostToken: string
): Promise<boolean> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode || !hostToken) return false;

  const stateKey = roomStateKey(roomCode);
  const cachedToken = await redis.hget(stateKey, "host_token");
  if (cachedToken) {
    return cachedToken === hostToken;
  }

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

/**
 * Updates active_users in the Redis room state Hash and refreshes the 24h TTL.
 */
export async function updateActiveUsers(
  rawCode: string,
  activeUsers: number
): Promise<void> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode) return;

  const stateKey = roomStateKey(roomCode);
  await redis
    .multi()
    .hset(stateKey, "active_users", String(activeUsers))
    .expire(stateKey, ROOM_TTL_SECONDS)
    .exec();
}

