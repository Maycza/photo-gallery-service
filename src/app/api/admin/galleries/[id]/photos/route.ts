import crypto from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, galleries, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";
import { processPhotoVariants } from "@/src/lib/images";
import { getStorageProvider } from "@/src/lib/storage/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const deleteSchema = z.object({
  photoIds: z
    .array(z.string().trim().min(1).max(128))
    .min(1)
    .max(5000)
    .refine((photoIds) => new Set(photoIds).size === photoIds.length),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id } = await context.params;
  const rows = await db
    .select()
    .from(galleries)
    .where(eq(galleries.id, id))
    .limit(1);

  const gallery = rows[0];
  if (!gallery) {
    return NextResponse.json({ error: "Nie znaleziono albumu." }, { status: 404 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Nieprawidłowy formularz plików." }, { status: 400 });
  }

  const files = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return NextResponse.json({ error: "Nie wybrano żadnych plików." }, { status: 400 });
  }

  const storage = getStorageProvider();
  const existingOrders = await db
    .select({ sortOrder: photos.sortOrder })
    .from(photos)
    .where(eq(photos.galleryId, gallery.id));

  let nextSortOrder =
    existingOrders.reduce((max, p) => Math.max(max, p.sortOrder), -1) + 1;

  const uploaded: Array<{ id: string; filenameOrig: string }> = [];
  const failed: Array<{ filename: string; error: string }> = [];

  for (const file of files) {
    const safeName = path.basename(file.name);
    const ext = path.extname(safeName).toLowerCase();

    if (file.size === 0) {
      failed.push({ filename: safeName, error: "Plik jest pusty." });
      continue;
    }

    if (!IMAGE_EXTS.has(ext)) {
      failed.push({ filename: safeName, error: "Nieobsługiwany format pliku." });
      continue;
    }

    const photoId = crypto.randomUUID();
    const origKey = `originals/${gallery.slug}/${photoId}${ext}`;
    const thumbKey = `thumbs/${gallery.slug}/${photoId}_480.webp`;
    const previewKey = `previews/${gallery.slug}/${photoId}_1600.webp`;

    const writtenKeys: string[] = [];

    try {
      const sourceBuffer = Buffer.from(await file.arrayBuffer());
      const processed = await processPhotoVariants({
        sourceBuffer,
        watermarkEnabled: false,
        watermarkText: gallery.title,
      });

      await storage.putBuffer(origKey, sourceBuffer);
      writtenKeys.push(origKey);

      await storage.putBuffer(thumbKey, processed.thumbBuffer);
      writtenKeys.push(thumbKey);

      await storage.putBuffer(previewKey, processed.previewBuffer);
      writtenKeys.push(previewKey);

      const sortOrder = nextSortOrder;
      nextSortOrder += 1;

      await db.insert(photos).values({
        id: photoId,
        galleryId: gallery.id,
        filenameOrig: safeName,
        storageKeyOrig: origKey,
        storageKeyThumb: thumbKey,
        storageKeyPreview: previewKey,
        storageKeyWatermark: null,
        width: processed.width,
        height: processed.height,
        bytesOrig: sourceBuffer.byteLength,
        blurhash: null,
        sortOrder,
        capturedAt: null,
        status: "ready",
      });

      uploaded.push({ id: photoId, filenameOrig: safeName });
    } catch {
      await Promise.allSettled(writtenKeys.map((k) => storage.delete(k)));
      failed.push({ filename: safeName, error: "Nie udało się przetworzyć pliku." });
    }
  }

  return NextResponse.json(
    { uploaded, failed },
    { status: uploaded.length > 0 ? 201 : 400 }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id } = await context.params;
  let data: z.infer<typeof deleteSchema>;
  try {
    data = deleteSchema.parse(await request.json());
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowa lista zaznaczonych zdjęć." },
      { status: 400 }
    );
  }

  const photoRows = await db
    .select()
    .from(photos)
    .where(and(eq(photos.galleryId, id), inArray(photos.id, data.photoIds)));

  if (photoRows.length !== data.photoIds.length) {
    return NextResponse.json(
      { error: "Nie znaleziono wszystkich zaznaczonych zdjęć w tym albumie." },
      { status: 404 }
    );
  }

  await db
    .update(galleries)
    .set({ coverPhotoId: null })
    .where(
      and(eq(galleries.id, id), inArray(galleries.coverPhotoId, data.photoIds))
    );
  await db
    .delete(photos)
    .where(and(eq(photos.galleryId, id), inArray(photos.id, data.photoIds)));

  const storage = getStorageProvider();
  const storageKeys = photoRows.flatMap((photo) =>
    [
      photo.storageKeyOrig,
      photo.storageKeyThumb,
      photo.storageKeyPreview,
      photo.storageKeyWatermark,
    ].filter((key): key is string => Boolean(key))
  );
  const cleanupResults = await Promise.allSettled(
    storageKeys.map((key) => storage.delete(key))
  );
  const failedCleanupCount = cleanupResults.filter(
    (result) => result.status === "rejected"
  ).length;

  if (failedCleanupCount > 0) {
    for (const result of cleanupResults) {
      if (result.status === "rejected") {
        console.error("[BULK_PHOTO_DELETE_STORAGE_ERROR]", result.reason);
      }
    }

    return NextResponse.json(
      {
        error: "Zdjęcia usunięto z albumu, ale nie udało się usunąć części plików.",
        deletedCount: photoRows.length,
        failedCleanupCount,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, deletedCount: photoRows.length });
}