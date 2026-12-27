import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, galleries } from "@/src/db";
import { isGalleryExpired } from "@/src/lib/auth";
import { formatGalleryDate } from "@/src/lib/gallery-date";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const galleryId = sql.raw('"galleries"."id"');
  const galleryCoverPhotoId = sql.raw('"galleries"."cover_photo_id"');
  const allGalleries = await db
    .select({
      id: galleries.id,
      slug: galleries.slug,
      title: galleries.title,
      coverPhotoId: sql<string | null>`(
        coalesce(
          (
            select p.id
            from photos p
            where p.id = ${galleryCoverPhotoId}
              and p.gallery_id = ${galleryId}
              and p.status = 'ready'
            limit 1
          ),
          (
            select p.id
            from photos p
            where p.gallery_id = ${galleryId}
              and p.status = 'ready'
              and p.width > p.height
            order by p.sort_order asc
            limit 1
          ),
          (
            select p.id
            from photos p
            where p.gallery_id = ${galleryId}
              and p.status = 'ready'
            order by p.sort_order asc
            limit 1
          )
        )
      )`,
      albumDate: galleries.albumDate,
      visibility: galleries.visibility,
      createdAt: galleries.createdAt,
      expiresAt: galleries.expiresAt,
    })
    .from(galleries)
    .orderBy(desc(galleries.createdAt));
  const activeGalleries = allGalleries.filter(
    (gallery) => !isGalleryExpired(gallery)
  );

  return (
    <main className="mx-auto min-h-dvh max-w-7xl px-4 py-8 sm:px-6">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-neutral-500">
            Self-hosted gallery
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">
            Albumy
          </h1>
          <p className="mt-2 text-sm text-neutral-400">
            Wybierz album, aby obejrzeć zdjęcia.
          </p>
        </div>
        <Link
          href="/admin"
          className="rounded-lg border border-neutral-700 px-4 py-2.5 text-sm font-medium text-neutral-200 transition hover:bg-neutral-800"
        >
          Panel administratora
        </Link>
      </header>

      {activeGalleries.length === 0 ? (
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 px-6 py-16 text-center">
          <h2 className="text-lg font-medium text-white">Brak albumów</h2>
          <p className="mt-2 text-sm text-neutral-400">
            Nowe albumy pojawią się tutaj po dodaniu ich w panelu.
          </p>
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {activeGalleries.map((gallery) => {
            const isPrivate = gallery.visibility === "private";
            const date = formatGalleryDate(gallery.createdAt, gallery.albumDate);

            return (
              <li key={gallery.id}>
                <Link
                  href={`/g/${gallery.slug}`}
                  className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-white"
                >
                  {gallery.coverPhotoId ? (
                    <img
                      src={`/api/photos/${gallery.coverPhotoId}/file?variant=${isPrivate ? "cover" : "thumb"}`}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-neutral-800 via-neutral-900 to-black" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/10" />

                  {isPrivate && (
                    <span className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/50 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        className="h-4 w-4"
                      >
                        <path
                          d="M7 10V7a5 5 0 0 1 10 0v3m-11 0h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Prywatny
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                    <p className="text-xs font-medium uppercase tracking-widest text-white/70">
                      {date}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold text-white sm:text-2xl">
                      {gallery.title}
                    </h2>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
