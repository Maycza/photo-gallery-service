import { createRequire } from "node:module";
import { PassThrough, Readable } from "node:stream";
import { NextResponse } from "next/server";
import type * as archiverNamespace from "archiver";
import { asc, eq } from "drizzle-orm";
import { db, downloadLogs, galleries, photos } from "@/src/db";
import { hasGalleryAccess } from "@/src/lib/auth";
import { getStorageProvider } from "@/src/lib/storage/local";

type ArchiverFactory = (
  format: "zip" | "tar",
  options?: archiverNamespace.ArchiverOptions
) => archiverNamespace.Archiver;

const require = createRequire(import.meta.url);
const rawArchiver = require("archiver") as
  | ArchiverFactory
  | { default?: ArchiverFactory };

const archiver: ArchiverFactory =
  typeof rawArchiver === "function"
    ? rawArchiver
    : (rawArchiver.default as ArchiverFactory);

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const normalizedSlug = slug.trim().toLowerCase();

  const galleryRows = await db
    .select()
    .from(galleries)
    .where(eq(galleries.slug, normalizedSlug))
    .limit(1);

  const gallery = galleryRows[0];
  if (!gallery) {
    return NextResponse.json({ error: "Nie znaleziono folderu." }, { status: 404 });
  }

  const allowed = await hasGalleryAccess(gallery);
  if (!allowed) {
    return NextResponse.json({ error: "Brak dostępu do folderu." }, { status: 401 });
  }

  if (!gallery.allowDownloads) {
    return NextResponse.json(
      { error: "Pobieranie paczek jest wyłączone dla tego folderu." },
      { status: 403 }
    );
  }

  const photoRows = await db
    .select()
    .from(photos)
    .where(eq(photos.galleryId, gallery.id))
    .orderBy(asc(photos.sortOrder));

  const readyPhotos = photoRows.filter((p) => p.status === "ready");
  if (readyPhotos.length === 0) {
    return NextResponse.json({ error: "Brak gotowych zdjęć do pobrania." }, { status: 404 });
  }

  const storage = getStorageProvider();
  const archive = archiver("zip", { zlib: { level: 0 } });
  const passThrough = new PassThrough();

  let totalBytes = 0;

  archive.on("data", (chunk: Buffer) => {
    totalBytes += chunk.byteLength;
  });

  archive.on("error", (err: unknown) => {
    const error = err instanceof Error ? err : new Error(String(err));
    passThrough.destroy(error);
  });

  passThrough.on("close", async () => {
    try {
      await db.insert(downloadLogs).values({
        galleryId: gallery.id,
        scope: "all",
        bytesSent: totalBytes,
      });
    } catch {
      // nie przerywaj po zakończeniu strumienia
    }
  });

  archive.pipe(passThrough);

  void (async () => {
    const usedNames = new Set<string>();
    try {
      for (const photo of readyPhotos) {
        if (!(await storage.exists(photo.storageKeyOrig))) continue;

        const baseName =
          photo.filenameOrig.replace(/[^a-zA-Z0-9._-]/g, "_") || `${photo.id}.jpg`;
        let entryName = baseName;
        let counter = 2;
        while (usedNames.has(entryName)) {
          const parsed = pathSplit(baseName);
          entryName = `${parsed.name}_${counter}${parsed.ext}`;
          counter += 1;
        }
        usedNames.add(entryName);

        const stream = await storage.getStream(photo.storageKeyOrig);
        archive.append(stream, { name: entryName });
      }
      await archive.finalize();
    } catch (err: unknown) {
      archive.abort();
      const error = err instanceof Error ? err : new Error(String(err));
      passThrough.destroy(error);
    }
  })();

  const safeSlug = gallery.slug.replace(/[^a-zA-Z0-9_-]/g, "_") || "gallery";
  const webStream = Readable.toWeb(passThrough) as ReadableStream<Uint8Array>;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${safeSlug}.zip"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function pathSplit(filename: string): { name: string; ext: string } {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0) return { name: filename, ext: "" };
  return { name: filename.slice(0, idx), ext: filename.slice(idx) };
}