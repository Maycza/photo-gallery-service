import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db, galleries, photos } from "@/src/db";
import { hasGalleryAccess, isGalleryExpired } from "@/src/lib/auth";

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

  if (isGalleryExpired(gallery)) {
    return NextResponse.json({ error: "Ten folder wygasł." }, { status: 410 });
  }

  const allowed = await hasGalleryAccess(gallery);
  if (!allowed) {
    return NextResponse.json(
      {
        error: "Brak dostępu. Wymagane hasło.",
        slug: gallery.slug,
        title: gallery.title,
        visibility: gallery.visibility,
      },
      { status: 401 }
    );
  }

  const readyPhotos = await db
    .select({
      id: photos.id,
      filenameOrig: photos.filenameOrig,
      width: photos.width,
      height: photos.height,
      bytesOrig: photos.bytesOrig,
      blurhash: photos.blurhash,
      sortOrder: photos.sortOrder,
      capturedAt: photos.capturedAt,
    })
    .from(photos)
    .where(and(eq(photos.galleryId, gallery.id), eq(photos.status, "ready")))
    .orderBy(asc(photos.sortOrder));

  return NextResponse.json({
    gallery: {
      id: gallery.id,
      slug: gallery.slug,
      title: gallery.title,
      visibility: gallery.visibility,
      expiresAt: gallery.expiresAt,
      allowDownloads: gallery.allowDownloads,
      watermarkEnabled: gallery.watermarkEnabled,
    },
    photos: readyPhotos,
  });
}