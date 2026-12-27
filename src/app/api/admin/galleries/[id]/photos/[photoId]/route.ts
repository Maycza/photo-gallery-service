import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, galleries, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";
import { getStorageProvider } from "@/src/lib/storage/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id, photoId } = await context.params;
  const rows = await db
    .select()
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.galleryId, id)))
    .limit(1);

  const photo = rows[0];
  if (!photo) {
    return NextResponse.json({ error: "Nie znaleziono zdjęcia." }, { status: 404 });
  }

  await db
    .update(galleries)
    .set({ coverPhotoId: null })
    .where(and(eq(galleries.id, id), eq(galleries.coverPhotoId, photoId)));

  await db
    .delete(photos)
    .where(and(eq(photos.id, photoId), eq(photos.galleryId, id)));

  const storage = getStorageProvider();
  const keys = [
    photo.storageKeyOrig,
    photo.storageKeyThumb,
    photo.storageKeyPreview,
    photo.storageKeyWatermark,
  ].filter((k): k is string => Boolean(k));

  await Promise.allSettled(keys.map((key) => storage.delete(key)));

  return NextResponse.json({ ok: true });
}