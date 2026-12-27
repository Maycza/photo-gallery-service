import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { Gallery } from "@/src/db";

const COOKIE_PREFIX = "cg_gallery_";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 dni

type GallerySessionPayload = {
  slug: string;
  pwdVer: number;
  exp: number;
};

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set and at least 16 chars long.");
    }
    return "dev-session-secret-change-in-env-local";
  }
  return secret;
}

export function getGalleryCookieName(slug: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(slug)
    .digest("hex")
    .slice(0, 12);
  return `${COOKIE_PREFIX}${digest}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createGallerySessionToken(slug: string, passwordVersion: number): string {
  const payload: GallerySessionPayload = {
    slug,
    pwdVer: passwordVersion,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyGallerySessionToken(
  token: string | undefined,
  expectedSlug: string,
  expectedPasswordVersion: number
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as GallerySessionPayload;

    const now = Math.floor(Date.now() / 1000);
    if (parsed.slug !== expectedSlug) return false;
    if (parsed.pwdVer !== expectedPasswordVersion) return false;
    if (typeof parsed.exp !== "number" || parsed.exp <= now) return false;
    return true;
  } catch {
    return false;
  }
}

export function isGalleryExpired(gallery: Pick<Gallery, "expiresAt">): boolean {
  if (!gallery.expiresAt) return false;
  return gallery.expiresAt <= Math.floor(Date.now() / 1000);
}

export async function hasGalleryAccess(gallery: Gallery): Promise<boolean> {
  if (isGalleryExpired(gallery)) return false;
  if (gallery.visibility === "public") return true;

  const cookieStore = await cookies();
  const token = cookieStore.get(getGalleryCookieName(gallery.slug))?.value;
  return verifyGallerySessionToken(token, gallery.slug, gallery.passwordVersion);
}

export function getGalleryCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}