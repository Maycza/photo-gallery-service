import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { AdminLoginForm } from "@/src/components/AdminLoginForm";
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
    .select()
    .from(photos)
    .where(eq(photos.galleryId, gallery.id))
    .orderBy(asc(photos.sortOrder));

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex items-center justify-between border-b border-neutral-800 pb-4">
        <div>
          <Link href="/admin" className="text-xs text-neutral-400 hover:text-white">
            ← Wróć do listy folderów
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-white">{gallery.title}</h1>
        </div>
        <span className="text-sm text-neutral-400">{items.length} pozycji</span>
      </header>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-neutral-400">
            <tr>
              <th className="px-4 py-3">Plik</th>
              <th className="px-4 py-3">Wymiary</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800 bg-neutral-950">
            {items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 text-neutral-200">{p.filenameOrig}</td>
                <td className="px-4 py-2.5 text-neutral-400">
                  {p.width}×{p.height}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={
                      p.status === "ready"
                        ? "text-emerald-400"
                        : p.status === "error"
                          ? "text-red-400"
                          : "text-amber-400"
                    }
                  >
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}