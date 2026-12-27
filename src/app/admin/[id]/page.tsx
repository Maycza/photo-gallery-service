import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { AdminGalleryPhotos } from "@/src/components/AdminGalleryPhotos";
import { AdminLoginForm } from "@/src/components/AdminLoginForm";
import { AdminLogoutButton } from "@/src/components/AdminLogoutButton";
import { db, galleries, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminGalleryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isAdminAuthenticated())) {
    return <AdminLoginForm />;
  }

  const { id } = await params;
  const rows = await db.select().from(galleries).where(eq(galleries.id, id)).limit(1);
  const gallery = rows[0];
  if (!gallery) notFound();

  const items = await db
    .select({
      id: photos.id,
      filenameOrig: photos.filenameOrig,
      width: photos.width,
      height: photos.height,
      bytesOrig: photos.bytesOrig,
      status: photos.status,
    })
    .from(photos)
    .where(eq(photos.galleryId, gallery.id))
    .orderBy(asc(photos.sortOrder));

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <Link href="/admin" className="text-xs text-neutral-400 hover:text-white">
            ← Wróć do listy folderów
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-white">{gallery.title}</h1>
          <p className="text-xs text-neutral-400">
            /g/{gallery.slug} • {items.length} zdjęć
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/g/${gallery.slug}`}
            target="_blank"
            className="rounded-lg border border-neutral-700 px-3.5 py-2 text-sm text-neutral-200 hover:bg-neutral-800"
          >
            Otwórz link
          </Link>
          <AdminLogoutButton />
        </div>
      </header>

      <AdminGalleryPhotos
        galleryId={gallery.id}
        coverPhotoId={gallery.coverPhotoId}
        photos={items}
      />
    </main>
  );
}