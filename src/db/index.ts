import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

function resolveDbPath(): string {
  const envPath =
    process.env.DATABASE_PATH ??
    process.env.DB_PATH ??
    path.resolve(process.cwd(), "../srv/gallery-data/gallery.db");

  const withoutPrefix = envPath.startsWith("file:")
    ? envPath.slice("file:".length)
    : envPath;

  return path.isAbsolute(withoutPrefix)
    ? withoutPrefix
    : path.resolve(process.cwd(), withoutPrefix);
}

const globalForDb = globalThis as unknown as {
  __gallerySqlite?: Database.Database;
  __galleryDb?: ReturnType<typeof drizzle<typeof schema>>;
};

function createDb() {
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");

  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}

if (!globalForDb.__gallerySqlite || !globalForDb.__galleryDb) {
  const created = createDb();
  globalForDb.__gallerySqlite = created.sqlite;
  globalForDb.__galleryDb = created.db;
}

export const sqlite = globalForDb.__gallerySqlite;
export const db = globalForDb.__galleryDb;
export * from "./schema";
