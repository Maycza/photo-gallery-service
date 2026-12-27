import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { PasswordGate } from "@/src/components/PasswordGate";
import { PhotoGrid } from "@/src/components/PhotoGrid";
import { db, galleries, photos } from "@/src/db";
import { hasGalleryAccess, isGalleryExpired } from "@/src/lib/auth";
import { getAutomaticCoverPhoto } from "@/src/lib/gallery-cover";
import { formatGalleryDate } from "@/src/lib/gallery-date";

export const dynamic = "force-dynamic";

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const normalizedSlug = slug.trim().toLowerCase();

  const galleryRows = await db
    .select()
    .from(galleries)
    .where(eq(galleries.slug, normalizedSlug))
    .limit(1);

  const gallery = galleryRows[0];
  if (!gallery) {
    notFound();
  }

  if (isGalleryExpired(gallery)) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12 text-center">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8">
          <h1 className="text-xl font-semibold text-white">{gallery.title}</h1>
          <p className="mt-2 text-sm text-neutral-400">
            Link do tej galerii wygasł.
          </p>
        </div>
      </main>
    );
  }

  const allowed = await hasGalleryAccess(gallery);
  if (!allowed) {
    return <PasswordGate slug={gallery.slug} title={gallery.title} />;
  }

  const readyPhotos = await db
    .select({
      id: photos.id,
      filenameOrig: photos.filenameOrig,
      width: photos.width,
      height: photos.height,
    })
    .from(photos)
    .where(and(eq(photos.galleryId, gallery.id), eq(photos.status, "ready")))
    .orderBy(asc(photos.sortOrder));

  return (
    <PhotoGrid
      slug={gallery.slug}
      title={gallery.title}
      coverPhotoId={
        readyPhotos.find((photo) => photo.id === gallery.coverPhotoId)?.id ??
        getAutomaticCoverPhoto(readyPhotos)?.id ??
        null
      }
      date={formatGalleryDate(gallery.createdAt, gallery.albumDate)}
      photos={readyPhotos}
      allowDownloads={gallery.allowDownloads}
      watermarkEnabled={gallery.watermarkEnabled}
    />
  );
}