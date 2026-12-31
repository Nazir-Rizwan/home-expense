/**
 * GET /api/health
 * Quick check that the server is configured and the database is reachable.
 * Returns no personal data.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

export async function GET() {
  const env = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    APP_PASSWORD: Boolean(process.env.APP_PASSWORD),
    AUTH_SECRET: (process.env.AUTH_SECRET?.length ?? 0) >= 32,
  };
  let database = false;
  let error: string | undefined;
  try {
    await getDb().execute(sql`select 1`);
    database = true;
  } catch (e) {
    error = e instanceof Error ? e.message.split("\n")[0] : "Unknown error";
  }
  const ok = database && env.APP_PASSWORD && env.AUTH_SECRET;
  // Error details are shown only in development so nothing leaks in production.
  const details = process.env.NODE_ENV === "production" ? undefined : error;
  return Response.json({ ok, env, database, error: details }, { status: ok ? 200 : 503 });
}
