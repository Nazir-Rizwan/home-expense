/**
 * Database connection.
 *
 * Only DATABASE_URL is needed, so you can switch between Neon, Supabase or
 * any other Postgres by changing that one environment variable.
 *
 *  - Neon:     use the "Pooled connection" string
 *  - Supabase: use the "Transaction pooler" string (port 6543)
 *
 * `prepare: false` is required by connection poolers (Supabase/Neon pooler).
 * `max: 1` because on Vercel every function instance is short-lived and the
 * pooler on the database side handles the real connection pooling.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  }
  const client = postgres(url, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 15 });
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reuse one connection across hot reloads in development and warm invocations in production.
const globalForDb = globalThis as unknown as { __db?: Db };

export function getDb(): Db {
  if (!globalForDb.__db) globalForDb.__db = createDb();
  return globalForDb.__db;
}
