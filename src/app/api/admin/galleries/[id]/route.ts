import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, galleries, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";
import { hashPassword } from "@/src/lib/auth";
import { getStorageProvider } from "@/src/lib/storage/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  coverPhotoId: z.string().min(1).max(128).nullable().optional(),
  albumDate: z.iso.date().nullable().optional(),
  visibility: z.enum(["public", "private"]).optional(),
  password: z.string().max(256).optional(),
  allowDownloads: z.boolean().optional(),
  watermarkEnabled: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id } = await context.params;
  const existingRows = await db
    .select()
    .from(galleries)
    .where(eq(galleries.id, id))
    .limit(1);

  const current = existingRows[0];
  if (!current) {
    return NextResponse.json({ error: "Nie znaleziono folderu." }, { status: 404 });
  }

  let data: z.infer<typeof patchSchema>;
  try {
    data = patchSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });
  }

  if (data.coverPhotoId) {
    const coverRows = await db
      .select({ id: photos.id })
      .from(photos)
      .where(
        and(
          eq(photos.id, data.coverPhotoId),
          eq(photos.galleryId, id),
          eq(photos.status, "ready")
        )
      )
      .limit(1);

    if (!coverRows[0]) {
      return NextResponse.json(
        { error: "Okładka musi być gotowym zdjęciem z tego albumu." },
        { status: 400 }
      );
    }
  }

  const nextVisibility = data.visibility ?? current.visibility;
  let nextPasswordHash = current.passwordHash;
  let nextPasswordVersion = current.passwordVersion;

  if (nextVisibility === "public") {
    nextPasswordHash = null;
    if (current.visibility !== "public") {
      nextPasswordVersion += 1;
    }
  } else {
    if (data.password && data.password.trim().length > 0) {
      nextPasswordHash = hashPassword(data.password.trim());
      nextPasswordVersion += 1;
    } else if (!nextPasswordHash) {
      return NextResponse.json(
        { error: "Folder prywatny wymaga podania hasła." },
        { status: 400 }
      );
    }
  }

  await db
    .update(galleries)
    .set({
      title: data.title?.trim() ?? current.title,
      visibility: nextVisibility,
      passwordHash: nextPasswordHash,
      passwordVersion: nextPasswordVersion,
      allowDownloads: data.allowDownloads ?? current.allowDownloads,
      watermarkEnabled: data.watermarkEnabled ?? current.watermarkEnabled,
      ...(data.coverPhotoId !== undefined
        ? { coverPhotoId: data.coverPhotoId }
        : {}),
      ...(data.albumDate !== undefined ? { albumDate: data.albumDate } : {}),
    })
    .where(eq(galleries.id, id));

  return NextResponse.json({ ok: true, passwordVersion: nextPasswordVersion });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id } = await context.params;
  const existingRows = await db
    .select({ id: galleries.id })
    .from(galleries)
    .where(eq(galleries.id, id))
    .limit(1);

  if (!existingRows[0]) {
    return NextResponse.json({ error: "Nie znaleziono folderu." }, { status: 404 });
  }

  const galleryPhotos = await db
    .select({
      storageKeyOrig: photos.storageKeyOrig,
      storageKeyThumb: photos.storageKeyThumb,
      storageKeyPreview: photos.storageKeyPreview,
      storageKeyWatermark: photos.storageKeyWatermark,
    })
    .from(photos)
    .where(eq(photos.galleryId, id));

  await db.delete(photos).where(eq(photos.galleryId, id));
  await db.delete(galleries).where(eq(galleries.id, id));

  const storage = getStorageProvider();
  const keys = galleryPhotos.flatMap((p) =>
    [
      p.storageKeyOrig,
      p.storageKeyThumb,
      p.storageKeyPreview,
      p.storageKeyWatermark,
    ].filter((k): k is string => Boolean(k))
  );

  await Promise.allSettled(keys.map((key) => storage.delete(key)));

  return NextResponse.json({ ok: true, deletedPhotos: galleryPhotos.length });
}