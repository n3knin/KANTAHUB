import "dotenv/config";
import cors from "cors";
import express, { Request, Response } from "express";
import Redis from "ioredis";
import { Pool } from "pg";

const PORT = Number(process.env.PORT) || 4000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";
const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://kantahub_user:secretpassword@localhost:5433/kantahub";
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

// PostgreSQL connection pool (reuses TCP connections across requests)
const pgPool = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 3000,
});

// Redis client (prevent unhandled 'error' events from crashing the server)
const redis = new Redis(REDIS_URL, {
  connectTimeout: 3000,
  maxRetriesPerRequest: 1,
});

redis.on("error", (err) => {
  console.error("[redis] connection error:", err.message);
});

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

const server = app.listen(PORT, () => {
  console.log(`[api] KantaHub server listening on http://localhost:${PORT}`);
  console.log(`[api] Health check: http://localhost:${PORT}/api/v1/health`);
});

// Graceful shutdown on Ctrl+C or container stop
async function shutdown(signal: string): Promise<void> {
  console.log(`\n[api] Received ${signal}, closing connections...`);
  server.close();
  await Promise.allSettled([pgPool.end(), redis.quit()]);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
