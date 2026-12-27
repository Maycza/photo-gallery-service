import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db, downloadLogs, galleries, photos } from "@/src/db";
import { hasGalleryAccess, isGalleryExpired } from "@/src/lib/auth";
import { getAutomaticCoverPhoto } from "@/src/lib/gallery-cover";
import { detectMimeTypeFromKey } from "@/src/lib/images";
import { getStorageProvider } from "@/src/lib/storage/local";

type Variant = "thumb" | "preview" | "orig" | "cover";

function parseVariant(raw: string | null): Variant {
  if (raw === "orig" || raw === "preview" || raw === "thumb" || raw === "cover") {
    return raw;
  }
  return "preview";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 128) {
    return NextResponse.json({ error: "Nieprawidłowe ID zdjęcia." }, { status: 400 });
  }

  const url = new URL(request.url);
  const variant = parseVariant(url.searchParams.get("variant"));
  const forceDownload = url.searchParams.get("download") === "1";

  const photoRows = await db
    .select()
    .from(photos)
    .where(eq(photos.id, id))
    .limit(1);

  const photo = photoRows[0];
  if (!photo || photo.status !== "ready") {
    return NextResponse.json({ error: "Nie znaleziono zdjęcia." }, { status: 404 });
  }

  const galleryRows = await db
    .select()
    .from(galleries)
    .where(eq(galleries.id, photo.galleryId))
    .limit(1);

  const gallery = galleryRows[0];
  if (!gallery) {
    return NextResponse.json({ error: "Nie znaleziono folderu." }, { status: 404 });
  }

  let isSelectedCover = false;
  if (variant === "cover") {
    const readyPhotos = await db
      .select({
        id: photos.id,
        width: photos.width,
        height: photos.height,
      })
      .from(photos)
      .where(and(eq(photos.galleryId, gallery.id), eq(photos.status, "ready")))
      .orderBy(asc(photos.sortOrder));
    const selectedCoverId =
      readyPhotos.find((readyPhoto) => readyPhoto.id === gallery.coverPhotoId)?.id ??
      getAutomaticCoverPhoto(readyPhotos)?.id;
    isSelectedCover = selectedCoverId === photo.id;

    if (!isSelectedCover) {
      return NextResponse.json(
        { error: "Nie znaleziono zdjęcia okładkowego." },
        { status: 404 }
      );
    }
  }

  const allowed = await hasGalleryAccess(gallery);
  const isPublicCover =
    variant === "cover" && isSelectedCover &&
    !isGalleryExpired(gallery);
  if (!allowed && !isPublicCover) {
    return NextResponse.json({ error: "Brak dostępu do folderu." }, { status: 401 });
  }

  let storageKey: string;
  if (variant === "orig") {
    if (!gallery.allowDownloads) {
      return NextResponse.json(
        { error: "Pobieranie oryginałów jest wyłączone." },
        { status: 403 }
      );
    }
    storageKey = photo.storageKeyOrig;
  } else if (variant === "thumb" || variant === "cover") {
    storageKey = photo.storageKeyThumb;
  } else {
    storageKey =
      gallery.watermarkEnabled && photo.storageKeyWatermark
        ? photo.storageKeyWatermark
        : photo.storageKeyPreview;
  }

  const storage = getStorageProvider();
  const stat = await storage.stat(storageKey);
  if (!stat.exists) {
    return NextResponse.json({ error: "Plik nie istnieje na dysku." }, { status: 404 });
  }

  const nodeStream = await storage.getStream(storageKey);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

  if (variant === "orig") {
    await db.insert(downloadLogs).values({
      galleryId: gallery.id,
      scope: "single",
      bytesSent: stat.size,
    });
  }

  const headers = new Headers();
  headers.set("Content-Type", detectMimeTypeFromKey(storageKey));
  headers.set("Content-Length", String(stat.size));
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set(
    "Cache-Control",
    (gallery.visibility === "public" || isPublicCover) && variant !== "orig"
      ? "public, max-age=86400, stale-while-revalidate=604800"
      : "private, max-age=3600"
  );

  if (forceDownload || variant === "orig") {
    const safeFilename = photo.filenameOrig.replace(/[^a-zA-Z0-9._-]/g, "_");
    headers.set("Content-Disposition", `attachment; filename="${safeFilename}"`);
  }

  return new NextResponse(webStream, { status: 200, headers });
}