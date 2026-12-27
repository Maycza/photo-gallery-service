import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, galleries, photos } from "@/src/db";
import { hashPassword } from "@/src/lib/auth";
import { processPhotoVariants } from "@/src/lib/images";
import { getStorageProvider } from "@/src/lib/storage/local";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);

type CliArgs = {
  dir: string;
  slug: string;
  title: string;
  visibility: "public" | "private";
  password?: string;
  allowDownloads: boolean;
  watermarkEnabled: boolean;
};

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg?.startsWith("--")) {
      const [key, inlineVal] = arg.slice(2).split("=", 2);
      if (inlineVal !== undefined) {
        map.set(key, inlineVal);
      } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
        map.set(key, argv[i + 1]);
        i += 1;
      } else {
        map.set(key, "true");
      }
    }
  }

  const dir = map.get("dir");
  const slug = map.get("slug")?.trim().toLowerCase();
  if (!dir || !slug) {
    throw new Error(
      'Użycie: npx tsx src/workers/ingest.ts --dir <folder> --slug <slug> [--visibility public|private] [--password <haslo>] [--title "Tytuł"]'
    );
  }

  const visibility = map.get("visibility") === "public" ? "public" : "private";
  const password = map.get("password");
  if (visibility === "private" && !password) {
    throw new Error("Folder 'private' wymaga podania --password.");
  }

  return {
    dir: path.resolve(dir),
    slug,
    title: map.get("title") ?? slug,
    visibility,
    password,
    allowDownloads: map.get("downloads") !== "false",
    watermarkEnabled: map.get("watermark") === "true",
  };
}

async function ensureGallery(args: CliArgs) {
  const existing = await db
    .select()
    .from(galleries)
    .where(eq(galleries.slug, args.slug))
    .limit(1);

  const nextPasswordHash =
    args.visibility === "private" && args.password
      ? hashPassword(args.password)
      : null;

  if (existing[0]) {
    const current = existing[0];
    const passwordChanged =
      args.visibility === "private" && args.password
        ? true
        : current.visibility !== args.visibility;

    const nextVersion = passwordChanged
      ? current.passwordVersion + 1
      : current.passwordVersion;

    await db
      .update(galleries)
      .set({
        title: args.title,
        visibility: args.visibility,
        passwordHash:
          args.visibility === "private" ? nextPasswordHash : null,
        passwordVersion: nextVersion,
        allowDownloads: args.allowDownloads,
        watermarkEnabled: args.watermarkEnabled,
      })
      .where(eq(galleries.id, current.id));

    return { ...current, watermarkEnabled: args.watermarkEnabled };
  }

  const newGallery = {
    id: crypto.randomUUID(),
    slug: args.slug,
    title: args.title,
    visibility: args.visibility,
    passwordHash: nextPasswordHash,
    passwordVersion: 1,
    expiresAt: null,
    allowDownloads: args.allowDownloads,
    watermarkEnabled: args.watermarkEnabled,
  };

  await db.insert(galleries).values(newGallery);
  return newGallery;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const storage = getStorageProvider();
  const gallery = await ensureGallery(args);

  const entries = await fs.readdir(args.dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "pl"));

  console.log(`Znaleziono ${files.length} zdjęć dla folderu "${gallery.slug}".`);

  for (let i = 0; i < files.length; i += 1) {
    const filename = files[i];
    const sourcePath = path.join(args.dir, filename);
    const photoId = crypto.randomUUID();
    const ext = path.extname(filename).toLowerCase() || ".jpg";

    const origKey = `originals/${gallery.slug}/${photoId}${ext}`;
    const thumbKey = `thumbs/${gallery.slug}/${photoId}_480.webp`;
    const previewKey = `previews/${gallery.slug}/${photoId}_1600.webp`;
    const wmKey = `watermarks/${gallery.slug}/${photoId}_wm.webp`;

    await db.insert(photos).values({
      id: photoId,
      galleryId: gallery.id,
      filenameOrig: filename,
      storageKeyOrig: origKey,
      storageKeyThumb: thumbKey,
      storageKeyPreview: previewKey,
      storageKeyWatermark: gallery.watermarkEnabled ? wmKey : null,
      width: 0,
      height: 0,
      bytesOrig: 0,
      blurhash: null,
      sortOrder: i,
      capturedAt: null,
      status: "pending",
    });

    try {
      const sourceBuffer = await fs.readFile(sourcePath);
      const processed = await processPhotoVariants({
        sourceBuffer,
        watermarkEnabled: gallery.watermarkEnabled,
        watermarkText: gallery.title,
      });

      await storage.putBuffer(origKey, sourceBuffer);
      await storage.putBuffer(thumbKey, processed.thumbBuffer);
      await storage.putBuffer(previewKey, processed.previewBuffer);

      if (processed.watermarkBuffer) {
        await storage.putBuffer(wmKey, processed.watermarkBuffer);
      }

      await db
        .update(photos)
        .set({
          width: processed.width,
          height: processed.height,
          bytesOrig: sourceBuffer.byteLength,
          status: "ready",
        })
        .where(eq(photos.id, photoId));

      console.log(`[OK] ${i + 1}/${files.length} ${filename}`);
    } catch (err) {
      await db
        .update(photos)
        .set({ status: "error" })
        .where(eq(photos.id, photoId));
      console.error(`[ERR] ${filename}:`, err);
    }
  }

  console.log("Import zakończony.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });