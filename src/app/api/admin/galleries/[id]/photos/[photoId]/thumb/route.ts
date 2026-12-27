import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, photos } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";
import { getStorageProvider } from "@/src/lib/storage/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  const { id, photoId } = await context.params;
  const rows = await db
    .select({ storageKeyPreview: photos.storageKeyPreview })
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.galleryId, id)))
    .limit(1);

  if (!rows[0]) {
    return NextResponse.json({ error: "Nie znaleziono zdjęcia." }, { status: 404 });
  }

  try {
    const storage = getStorageProvider();
    const info = await storage.stat(rows[0].storageKeyPreview);
    if (!info.exists) {
      return NextResponse.json({ error: "Brak pliku miniatury." }, { status: 404 });
    }

    const nodeStream = await storage.getStream(rows[0].storageKeyPreview);
    const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(info.size),
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Brak pliku miniatury." }, { status: 404 });
  }
}