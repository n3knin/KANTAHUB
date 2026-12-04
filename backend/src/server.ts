import "dotenv/config";
import http from "node:http";
import cors from "cors";
import express, { Request, Response } from "express";
import { Server } from "socket.io";
import { closeClients, pgPool, redis } from "./config/clients";
import roomRoutes from "./routes/rooms";
import songRoutes from "./routes/songs";
import { registerRoomHandlers } from "./sockets/roomHandlers";

const PORT = Number(process.env.PORT) || 4000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());

/**
 * Health check endpoint: verifies both PostgreSQL and Redis are reachable.
 */
app.get("/api/v1/health", async (_req: Request, res: Response) => {
  const checks = {
    postgres: "down" as "up" | "down",
    redis: "down" as "up" | "down",
  };

  try {
    await pgPool.query("SELECT 1");
    checks.postgres = "up";
  } catch (err) {
    console.error("[health] postgres check failed:", (err as Error).message);
  }

  try {
    const pong = await redis.ping();
    if (pong === "PONG") {
      checks.redis = "up";
    }
  } catch (err) {
    console.error("[health] redis check failed:", (err as Error).message);
  }

  const allHealthy = checks.postgres === "up" && checks.redis === "up";

  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? "ok" : "degraded",
    service: "kantahub-api",
    uptimeSeconds: Math.floor(process.uptime()),
    checks,
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/v1/songs", songRoutes);
app.use("/api/v1/rooms", roomRoutes);

// Wrap Express in a raw HTTP server so Socket.io can share the same port
const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
  },
});

registerRoomHandlers(io);

httpServer.listen(PORT, () => {
  console.log(`[api] KantaHub server listening on http://localhost:${PORT}`);
  console.log(`[api] Health check: http://localhost:${PORT}/api/v1/health`);
  console.log(`[socket] Socket.io ready on ws://localhost:${PORT}`);
});

// Graceful shutdown on Ctrl+C or container stop
async function shutdown(signal: string): Promise<void> {
  console.log(`\n[api] Received ${signal}, closing connections...`);
  io.close();
  httpServer.close();
  await closeClients();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
