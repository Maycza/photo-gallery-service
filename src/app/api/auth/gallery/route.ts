import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, galleries } from "@/src/db";
import {
  createGallerySessionToken,
  getGalleryCookieName,
  getGalleryCookieOptions,
  hashPassword,
  isGalleryExpired,
  verifyPassword,
} from "@/src/lib/auth";
import { checkRateLimit, getClientIp, hashIp, recordAuthAttempt } from "@/src/lib/rate-limit";

const bodySchema = z.object({
  slug: z.string().min(1).max(120),
  password: z.string().min(1).max(256),
});

export async function POST(request: Request) {
  let parsed: z.infer<typeof bodySchema>;
  try {
    const json = await request.json();
    parsed = bodySchema.parse(json);
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe dane żądania." }, { status: 400 });
  }

  const slug = parsed.slug.trim().toLowerCase();
  const ipHash = hashIp(getClientIp(request.headers));

  const limit = await checkRateLimit(slug, ipHash);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Za dużo nieudanych prób. Spróbuj ponownie później." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  const found = await db
    .select()
    .from(galleries)
    .where(eq(galleries.slug, slug))
    .limit(1);

  const gallery = found[0];
  if (!gallery) {
    await recordAuthAttempt({ gallerySlug: slug, ipHash, succeeded: false });
    return NextResponse.json({ error: "Nieprawidłowy folder lub hasło." }, { status: 401 });
  }

  if (isGalleryExpired(gallery)) {
    return NextResponse.json({ error: "Ten folder wygasł." }, { status: 410 });
  }

  if (gallery.visibility === "public") {
    return NextResponse.json({ ok: true, visibility: "public" });
  }

  const ok = verifyPassword(parsed.password, gallery.passwordHash);
  await recordAuthAttempt({ gallerySlug: slug, ipHash, succeeded: ok });

  if (!ok) {
    return NextResponse.json({ error: "Nieprawidłowe hasło." }, { status: 401 });
  }

  const token = createGallerySessionToken(gallery.slug, gallery.passwordVersion);
  const response = NextResponse.json({ ok: true, slug: gallery.slug });

  response.cookies.set(
    getGalleryCookieName(gallery.slug),
    token,
    getGalleryCookieOptions()
  );

  return response;
}

export { hashPassword };