import { desc, sql } from "drizzle-orm";
import { AdminCreateGalleryForm } from "@/src/components/AdminCreateGalleryForm";
import { AdminGalleryRow } from "@/src/components/AdminGalleryRow";
import { AdminLoginForm } from "@/src/components/AdminLoginForm";
import { AdminLogoutButton } from "@/src/components/AdminLogoutButton";
import { db, galleries, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdminAuthenticated())) {
    return <AdminLoginForm />;
  }

  const allGalleries = await db
    .select()
    .from(galleries)
    .orderBy(desc(galleries.createdAt));

  const counts = await db
    .select({
      galleryId: photos.galleryId,
      total: sql<number>`count(*)`,
      errors: sql<number>`sum(case when ${photos.status} = 'error' then 1 else 0 end)`,
    })
    .from(photos)
    .groupBy(photos.galleryId);

  const countMap = new Map(
    counts.map((c) => [c.galleryId, { total: Number(c.total), errors: Number(c.errors ?? 0) }])
  );

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-white">Foldery klientów</h1>
          <p className="text-sm text-neutral-400">
            Dodawaj albumy w panelu albo importuj duże paczki przez CLI (`ingest.ts`).
          </p>
        </div>
        <AdminLogoutButton />
      </header>

      <AdminCreateGalleryForm />

      {allGalleries.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-10 text-center text-sm text-neutral-400">
          Brak albumów. Dodaj pierwszy w formularzu powyżej.
        </div>
      ) : (
        <div className="space-y-4">
          {allGalleries.map((g) => {
            const stats = countMap.get(g.id) ?? { total: 0, errors: 0 };
            return (
              <AdminGalleryRow
                key={g.id}
                gallery={g}
                photoCount={stats.total}
                errorCount={stats.errors}
              />
            );
          })}
        </div>
      )}
    </main>
  );
}