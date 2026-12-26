import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const rawDbPath =
  process.env.DATABASE_PATH ??
  process.env.DB_PATH ??
  "../srv/gallery-data/gallery.db";

const normalizedPath = rawDbPath.startsWith("file:")
  ? rawDbPath
  : `file:${rawDbPath}`;

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: normalizedPath,
  },
  strict: true,
  verbose: true,
});