import "dotenv/config";
import Redis from "ioredis";
import { Pool } from "pg";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://kantahub_user:secretpassword@localhost:5433/kantahub";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

// Shared PostgreSQL connection pool (reuses TCP connections across queries)
export const pgPool = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 3000,
});

// Shared Redis client (attach error handler so transient failures don't crash Node)
export const redis = new Redis(REDIS_URL, {
  connectTimeout: 3000,
  maxRetriesPerRequest: 1,
});

redis.on("error", (err) => {
  console.error("[redis] connection error:", err.message);
});

export async function closeClients(): Promise<void> {
  await Promise.allSettled([pgPool.end(), redis.quit()]);
}
