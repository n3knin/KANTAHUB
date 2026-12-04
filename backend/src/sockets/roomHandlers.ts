import { Server, Socket } from "socket.io";
import { pgPool, redis } from "../config/clients";
import {
  normalizeRoomCode,
  roomQueueKey,
  roomSkipVotesKey,
  roomStateKey,
  verifyRoom,
} from "../services/roomService";

const ROOM_TTL_SECONDS = 60 * 60 * 24;

export interface JoinRoomPayload {
  room_code: string;
  user_name?: string;
  guest_id?: string;
  role?: "guest" | "host";
  host_token?: string;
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

        const [stateHash, rawQueue, skipCount] = await Promise.all([
          redis.hgetall(stateKey),
          redis.lrange(roomQueueKey(roomCode), 0, -1),
          redis.scard(roomSkipVotesKey(roomCode)),
        ]);

        const currentSong =
          stateHash.current_song && stateHash.current_song !== "null"
            ? JSON.parse(stateHash.current_song)
            : null;

        const queue = rawQueue.map((item) => JSON.parse(item));

        // Send full snapshot to the device that just joined
        socket.emit("room_sync", {
          room_code: roomCode,
          current_song: currentSong,
          is_playing: stateHash.is_playing === "true",
          queue,
          active_users: activeUsers,
          skip_count: skipCount,
        });

        // Notify everyone in the room of updated user count
        io.to(roomCode).emit("room_stats", {
          active_users: activeUsers,
          skip_count: skipCount,
        });

        console.log(
          `[socket] ${role} "${userName}" joined ${roomCode} (${activeUsers} active)`
        );
      } catch (err) {
        console.error("[socket] join_room error:", (err as Error).message);
        socket.emit("room_error", { message: "Failed to join room" });
      }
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
