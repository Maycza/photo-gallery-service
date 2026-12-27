import crypto from "node:crypto";
import { cookies } from "next/headers";
import { verifyPassword } from "@/src/lib/auth";

const ADMIN_COOKIE_NAME = "cg_admin_session";
const ADMIN_TTL_SECONDS = 60 * 60 * 12; // 12 godzin

function getAdminSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set and at least 16 chars long.");
    }
    return "dev-session-secret-change-in-env-local";
  }
  return secret;
}

export function verifyAdminPassword(password: string): boolean {
  const raw = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!raw) return false;
  const normalized = raw.split(":").join("$");
  return verifyPassword(password, normalized);
}

function sign(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAdminSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createAdminSessionToken(): string {
  const payload = {
    role: "admin",
    exp: Math.floor(Date.now() / 1000) + ADMIN_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${payloadB64}.${sign(payloadB64)}`;
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, sig] = parts;
  const expected = sign(payloadB64);

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };

    return (
      parsed.role === "admin" &&
      typeof parsed.exp === "number" &&
      parsed.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminSessionToken(store.get(ADMIN_COOKIE_NAME)?.value);
}

export function getAdminCookieConfig() {
  return {
    name: ADMIN_COOKIE_NAME,
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ADMIN_TTL_SECONDS,
    },
  };
}