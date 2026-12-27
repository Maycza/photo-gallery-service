import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const galleries = sqliteTable("galleries", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  coverPhotoId: text("cover_photo_id"),
  albumDate: text("album_date"),
  visibility: text("visibility", { enum: ["public", "private"] })
    .notNull()
    .default("private"),
  passwordHash: text("password_hash"),
  passwordVersion: integer("password_version").notNull().default(1),
  expiresAt: integer("expires_at"),
  allowDownloads: integer("allow_downloads", { mode: "boolean" })
    .notNull()
    .default(true),
  watermarkEnabled: integer("watermark_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch())`),
});

export const photos = sqliteTable(
  "photos",
  {
    id: text("id").primaryKey(),
    galleryId: text("gallery_id")
      .notNull()
      .references(() => galleries.id, { onDelete: "cascade" }),
    filenameOrig: text("filename_orig").notNull(),
    storageKeyOrig: text("storage_key_orig").notNull(),
    storageKeyThumb: text("storage_key_thumb").notNull(),
    storageKeyPreview: text("storage_key_preview").notNull(),
    storageKeyWatermark: text("storage_key_watermark"),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytesOrig: integer("bytes_orig").notNull(),
    blurhash: text("blurhash"),
    sortOrder: integer("sort_order").notNull().default(0),
    capturedAt: integer("captured_at"),
    status: text("status", { enum: ["pending", "ready", "error"] })
      .notNull()
      .default("pending"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("photos_gallery_sort_idx").on(table.galleryId, table.sortOrder),
    index("photos_gallery_status_idx").on(table.galleryId, table.status),
  ]
);

export const authAttempts = sqliteTable(
  "auth_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gallerySlug: text("gallery_slug").notNull(),
    ipHash: text("ip_hash").notNull(),
    succeeded: integer("succeeded", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("auth_attempts_lookup_idx").on(
      table.gallerySlug,
      table.ipHash,
      table.createdAt
    ),
  ]
);

export const downloadLogs = sqliteTable(
  "download_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    galleryId: text("gallery_id")
      .notNull()
      .references(() => galleries.id, { onDelete: "cascade" }),
    scope: text("scope", { enum: ["single", "all"] }).notNull(),
    bytesSent: integer("bytes_sent").notNull().default(0),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("download_logs_gallery_idx").on(table.galleryId, table.createdAt),
  ]
);

export type Gallery = typeof galleries.$inferSelect;
export type NewGallery = typeof galleries.$inferInsert;
export type Photo = typeof photos.$inferSelect;
export type NewPhoto = typeof photos.$inferInsert;