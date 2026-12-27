import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db, downloadLogs, galleries, photos } from "@/src/db";
import { hasGalleryAccess } from "@/src/lib/auth";
import { getStorageProvider } from "@/src/lib/storage/local";

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Update(crc: number, chunk: Uint8Array): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < chunk.length; i += 1) {
    c = CRC32_TABLE[(c ^ chunk[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  return { dosTime, dosDate };
}

function pathSplit(filename: string): { name: string; ext: string } {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0) return { name: filename, ext: "" };
  return { name: filename.slice(0, idx), ext: filename.slice(idx) };
}

type CentralRecord = {
  entryNameBuf: Buffer;
  crc32: number;
  size: number;
  offset: number;
  dosTime: number;
  dosDate: number;
};

async function createZipResponse(slug: string, requestedPhotoIds?: string[]) {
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

  const allowed = await hasGalleryAccess(gallery);
  if (!allowed) {
    return NextResponse.json({ error: "Brak dostępu do folderu." }, { status: 401 });
  }

  if (!gallery.allowDownloads) {
    return NextResponse.json(
      { error: "Pobieranie paczek jest wyłączone dla tego folderu." },
      { status: 403 }
    );
  }

  const photoRows = await db
    .select()
    .from(photos)
    .where(eq(photos.galleryId, gallery.id))
    .orderBy(asc(photos.sortOrder));

  const selectedIds = requestedPhotoIds ? new Set(requestedPhotoIds) : null;
  const readyPhotos = photoRows.filter(
    (photo) =>
      photo.status === "ready" &&
      (!selectedIds || selectedIds.has(photo.id))
  );
  if (readyPhotos.length === 0) {
    return NextResponse.json({ error: "Brak gotowych zdjęć do pobrania." }, { status: 404 });
  }
  if (requestedPhotoIds && readyPhotos.length !== requestedPhotoIds.length) {
    return NextResponse.json(
      { error: "Nie znaleziono wszystkich zaznaczonych zdjęć w tym albumie." },
      { status: 404 }
    );
  }

  const storage = getStorageProvider();
  const safeSlug = gallery.slug.replace(/[^a-zA-Z0-9_-]/g, "_") || "gallery";

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  let totalBytesSent = 0;
  const writeChunk = async (buf: Uint8Array) => {
    totalBytesSent += buf.byteLength;
    await writer.write(buf);
  };

  void (async () => {
    const usedNames = new Set<string>();
    const centralRecords: CentralRecord[] = [];
    let offset = 0;
    const { dosTime, dosDate } = dosDateTime();

    try {
      for (const photo of readyPhotos) {
        if (!(await storage.exists(photo.storageKeyOrig))) continue;

        const baseName =
          photo.filenameOrig.replace(/[^a-zA-Z0-9._-]/g, "_") || `${photo.id}.jpg`;
        let entryName = baseName;
        let counter = 2;
        while (usedNames.has(entryName)) {
          const parsed = pathSplit(baseName);
          entryName = `${parsed.name}_${counter}${parsed.ext}`;
          counter += 1;
        }
        usedNames.add(entryName);

        const entryNameBuf = Buffer.from(entryName, "utf8");
        const stat = await storage.stat(photo.storageKeyOrig);
        const fileSize = stat.size;

        // 1. Przelot: liczymy CRC32 i rozmiar bez trzymania wszystkiego w jednej tablicy
        const crcStream = await storage.getStream(photo.storageKeyOrig);
        let crc = 0;
        let actualSize = 0;
        for await (const chunk of crcStream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          crc = crc32Update(crc, buf);
          actualSize += buf.byteLength;
        }

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0x0800, 6);
        localHeader.writeUInt16LE(0, 8);
        localHeader.writeUInt16LE(dosTime, 10);
        localHeader.writeUInt16LE(dosDate, 12);
        localHeader.writeUInt32LE(crc >>> 0, 14);
        localHeader.writeUInt32LE((actualSize || fileSize) >>> 0, 18);
        localHeader.writeUInt32LE((actualSize || fileSize) >>> 0, 22);
        localHeader.writeUInt16LE(entryNameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        await writeChunk(localHeader);
        await writeChunk(entryNameBuf);

        // 2. Strumieniowy zapis zawartości pliku
        const dataStream = await storage.getStream(photo.storageKeyOrig);
        for await (const chunk of dataStream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          await writeChunk(buf);
        }

        centralRecords.push({
          entryNameBuf,
          crc32: crc >>> 0,
          size: actualSize >>> 0,
          offset: offset >>> 0,
          dosTime,
          dosDate,
        });

        offset += localHeader.length + entryNameBuf.length + actualSize;
      }

      const centralStart = offset;
      let centralSize = 0;

      for (const rec of centralRecords) {
        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(20, 6);
        header.writeUInt16LE(0x0800, 8);
        header.writeUInt16LE(0, 10);
        header.writeUInt16LE(rec.dosTime, 12);
        header.writeUInt16LE(rec.dosDate, 14);
        header.writeUInt32LE(rec.crc32, 16);
        header.writeUInt32LE(rec.size, 20);
        header.writeUInt32LE(rec.size, 24);
        header.writeUInt16LE(rec.entryNameBuf.length, 28);
        header.writeUInt16LE(0, 30);
        header.writeUInt16LE(0, 32);
        header.writeUInt16LE(0, 34);
        header.writeUInt16LE(0, 36);
        header.writeUInt32LE(0, 38);
        header.writeUInt32LE(rec.offset, 42);

        await writeChunk(header);
        await writeChunk(rec.entryNameBuf);
        centralSize += header.length + rec.entryNameBuf.length;
      }

      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(0, 4);
      eocd.writeUInt16LE(0, 6);
      eocd.writeUInt16LE(centralRecords.length, 8);
      eocd.writeUInt16LE(centralRecords.length, 10);
      eocd.writeUInt32LE(centralSize >>> 0, 12);
      eocd.writeUInt32LE(centralStart >>> 0, 16);
      eocd.writeUInt16LE(0, 20);

      await writeChunk(eocd);
      await writer.close();

      try {
        await db.insert(downloadLogs).values({
          galleryId: gallery.id,
          scope: "all",
          bytesSent: totalBytesSent,
        });
      } catch {
        // nie przerywaj po zakończeniu pobierania
      }
    } catch (err) {
      console.error("[ZIP_STREAM_ERROR]", err);
      try {
        await writer.abort(err instanceof Error ? err : new Error(String(err)));
      } catch {
        // ignoruj wtórny błąd zamknięcia
      }
    }
  })();

  return new NextResponse(readable, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${safeSlug}${requestedPhotoIds ? "-wybrane" : ""}.zip"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  return createZipResponse(slug);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowy formularz pobierania." },
      { status: 400 }
    );
  }

  const photoIdsValue = formData.get("photoIds");
  if (typeof photoIdsValue !== "string" || photoIdsValue.length > 650_000) {
    return NextResponse.json(
      { error: "Nieprawidłowa lista zaznaczonych zdjęć." },
      { status: 400 }
    );
  }

  const photoIds = photoIdsValue.split(",");
  if (
    photoIds.length === 0 ||
    photoIds.length > 5000 ||
    photoIds.some((id) => id.length === 0 || id.length > 128) ||
    new Set(photoIds).size !== photoIds.length
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa lista zaznaczonych zdjęć." },
      { status: 400 }
    );
  }

  const { slug } = await context.params;
  return createZipResponse(slug, photoIds);
}