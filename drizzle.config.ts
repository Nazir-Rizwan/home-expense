/**
 * Drizzle Kit config (database migrations).
 *   npm run db:generate  -> creates SQL files in ./drizzle from src/server/schema.ts
 *   npm run db:migrate   -> runs those SQL files against your database
 */
import { defineConfig } from "drizzle-kit";

// Load .env.local when running drizzle-kit from the terminal.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local: use real environment variables
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    // Migrations prefer a direct (non-pooled) connection when one is given.
    url: process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "",
  },
});
