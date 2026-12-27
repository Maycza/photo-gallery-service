import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config as loadEnv } from "dotenv";

// Priorytet jak w Next.js: środowisko systemowe > .env.local > .env
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type CliArgs = {
  dir: string;
  slug: string;
  title?: string;
  visibility?: "public" | "private";
  password?: string;
  allowDownloads?: boolean;
};

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg?.startsWith("--")) continue;

    const raw = arg.slice(2);
    const eqIndex = raw.indexOf("=");
    if (eqIndex !== -1) {
      map.set(raw.slice(0, eqIndex), raw.slice(eqIndex + 1));
    } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
      map.set(raw, argv[i + 1]);
      i += 1;
    } else {
      map.set(raw, "true");
    }
  }

  const rawDir = map.get("dir")?.trim();
  const slug = map.get("slug")?.trim().toLowerCase();

  if (!rawDir || !slug) {
    throw new Error(
      'Użycie: npx tsx src/workers/ingest.ts --dir <folder> --slug <slug> [--visibility public|private] [--title "Tytuł"] [--downloads true|false]'
    );
  }

  if (!SLUG_RE.test(slug)) {
    throw new Error(
      `Nieprawidłowy --slug ("${slug}"). Dozwolone są tylko małe litery a-z, cyfry 0-9 i myślniki.`
    );
  }

  let visibility: "public" | "private" | undefined;
  if (map.has("visibility")) {
    const v = map.get("visibility");
    if (v !== "public" && v !== "private") {
      throw new Error('Flaga --visibility przyjmuje tylko "public" albo "private".');
    }
    visibility = v;
  }

  let allowDownloads: boolean | undefined;
  if (map.has("downloads")) {
    const d = map.get("downloads");
    if (d !== "true" && d !== "false") {
      throw new Error('Flaga --downloads przyjmuje tylko "true" albo "false".');
    }
    allowDownloads = d === "true";
  }

  const cliPassword = map.get("password");
  if (cliPassword) {
    console.warn(
      "[UWAGA] Flaga --password trafia do historii terminala. Na produkcji lepiej użyć zmiennej GALLERY_PASSWORD."
    );
  }

  const envPassword = process.env.GALLERY_PASSWORD;
  const password = cliPassword ?? (envPassword ? envPassword : undefined);
  const title = map.get("title")?.trim() || undefined;

  return {
    dir: path.resolve(rawDir),
    slug,
    title,
    visibility,
    password,
    allowDownloads,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const dirStats = await fs.stat(args.dir).catch(() => null);
  if (!dirStats || !dirStats.isDirectory()) {
    throw new Error(`Podana ścieżka nie istnieje lub nie jest katalogiem: ${args.dir}`);
  }

  // Dynamiczny import dopiero po wczytaniu .env.local i .env
  const [
    { eq },
    { db, galleries, photos },
    { hashPassword },
    { processPhotoVariants },
    { getStorageProvider },
  ] = await Promise.all([
    import("drizzle-orm"),
    import("@/src/db"),
    import("@/src/lib/auth"),
    import("@/src/lib/images"),
    import("@/src/lib/storage/local"),
  ]);

  const storage = getStorageProvider();

  const existing = await db
    .select()
    .from(galleries)
    .where(eq(galleries.slug, args.slug))
    .limit(1);

  let gallery;
  if (existing[0]) {
    const current = existing[0];
    const nextVisibility =
      args.visibility ?? (current.visibility === "public" ? "public" : "private");
    const nextTitle = args.title ?? current.title;
    const nextAllowDownloads = args.allowDownloads ?? current.allowDownloads;

    if (nextVisibility === "private" && !current.passwordHash && !args.password) {
      throw new Error(
        "Zmiana albumu na 'private' wymaga podania hasła (GALLERY_PASSWORD lub --password)."
      );
    }

    const switchingToPublic =
      current.visibility === "private" && nextVisibility === "public";
    const settingNewPassword = nextVisibility === "private" && Boolean(args.password);

    const nextPasswordHash =
      nextVisibility === "public"
        ? null
        : settingNewPassword && args.password
          ? hashPassword(args.password)
          : current.passwordHash;

    const nextVersion =
      switchingToPublic || settingNewPassword
        ? current.passwordVersion + 1
        : current.passwordVersion;

    await db
      .update(galleries)
      .set({
        title: nextTitle,
        visibility: nextVisibility,
        passwordHash: nextPasswordHash,
        passwordVersion: nextVersion,
        allowDownloads: nextAllowDownloads,
        watermarkEnabled: false,
      })
      .where(eq(galleries.id, current.id));

    gallery = {
      ...current,
      title: nextTitle,
      visibility: nextVisibility,
      passwordHash: nextPasswordHash,
      passwordVersion: nextVersion,
      allowDownloads: nextAllowDownloads,
      watermarkEnabled: false,
    };
  } else {
    const visibility = args.visibility ?? "private";
    if (visibility === "private" && !args.password) {
      throw new Error(
        "Nowy album 'private' wymaga podania hasła (zmienna GALLERY_PASSWORD lub flaga --password)."
      );
    }

    const newGallery = {
      id: crypto.randomUUID(),
      slug: args.slug,
      title: args.title ?? args.slug,
      visibility,
      passwordHash:
        visibility === "private" && args.password ? hashPassword(args.password) : null,
      passwordVersion: 1,
      expiresAt: null,
      allowDownloads: args.allowDownloads ?? true,
      watermarkEnabled: false,
    };

    await db.insert(galleries).values(newGallery);
    gallery = newGallery;
  }

  const entries = await fs.readdir(args.dir, { withFileTypes: true });
  const files = entries
    // e.isFile() pomija podkatalogi i symlinki
    .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "pl"));

  const existingPhotos = await db
    .select({
      filenameOrig: photos.filenameOrig,
      bytesOrig: photos.bytesOrig,
      sortOrder: photos.sortOrder,
      status: photos.status,
    })
    .from(photos)
    .where(eq(photos.galleryId, gallery.id));

  const existingReadyKeys = new Set(
    existingPhotos
      .filter((p) => p.status === "ready")
      .map((p) => `${p.filenameOrig}::${p.bytesOrig}`)
  );

  let nextSortOrder =
    existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1) + 1;

  console.log(`Znaleziono ${files.length} plików dla albumu "${gallery.slug}".`);

  let okCount = 0;
  let skipCount = 0;
  let errCount = 0;

  for (let i = 0; i < files.length; i += 1) {
    const filename = files[i];
    const sourcePath = path.join(args.dir, filename);

    const fileStat = await fs.lstat(sourcePath).catch(() => null);
    if (!fileStat || !fileStat.isFile()) {
      skipCount += 1;
      console.log(`[SKIP] ${i + 1}/${files.length} ${filename} (nie jest zwykłym plikiem)`);
      continue;
    }

    const dedupeKey = `${filename}::${fileStat.size}`;
    if (existingReadyKeys.has(dedupeKey)) {
      skipCount += 1;
      console.log(`[SKIP] ${i + 1}/${files.length} ${filename} (już w albumie)`);
      continue;
    }

    const photoId = crypto.randomUUID();
    const ext = path.extname(filename).toLowerCase() || ".jpg";
    const sortOrder = nextSortOrder;
    nextSortOrder += 1;

    const origKey = `originals/${gallery.slug}/${photoId}${ext}`;
    const thumbKey = `thumbs/${gallery.slug}/${photoId}_480.webp`;
    const previewKey = `previews/${gallery.slug}/${photoId}_1600.webp`;

    await db.insert(photos).values({
      id: photoId,
      galleryId: gallery.id,
      filenameOrig: filename,
      storageKeyOrig: origKey,
      storageKeyThumb: thumbKey,
      storageKeyPreview: previewKey,
      storageKeyWatermark: null,
      width: 0,
      height: 0,
      bytesOrig: fileStat.size,
      blurhash: null,
      sortOrder,
      capturedAt: null,
      status: "pending",
    });

    try {
      // Oryginał zapisywany 1:1 bez skalowania, rekompresji ani utraty metadanych
      const sourceBuffer = await fs.readFile(sourcePath);
      const processed = await processPhotoVariants({
        sourceBuffer,
        watermarkEnabled: false,
        watermarkText: gallery.title,
      });

      await storage.putBuffer(origKey, sourceBuffer);
      await storage.putBuffer(thumbKey, processed.thumbBuffer);
      await storage.putBuffer(previewKey, processed.previewBuffer);

      await db
        .update(photos)
        .set({
          width: processed.width,
          height: processed.height,
          bytesOrig: sourceBuffer.byteLength,
          status: "ready",
        })
        .where(eq(photos.id, photoId));

      existingReadyKeys.add(`${filename}::${sourceBuffer.byteLength}`);
      okCount += 1;
      console.log(`[OK] ${i + 1}/${files.length} ${filename}`);
    } catch (err) {
      await db
        .update(photos)
        .set({ status: "error" })
        .where(eq(photos.id, photoId));
      errCount += 1;
      console.error(`[ERR] ${filename}:`, err);
    }
  }

  console.log(
    `Import zakończony. Dodano: ${okCount}, pominięto: ${skipCount}, błędy: ${errCount}.`
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });