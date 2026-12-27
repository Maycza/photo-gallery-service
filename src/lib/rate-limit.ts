import crypto from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { authAttempts, db } from "@/src/db";

const WINDOW_SECONDS = 15 * 60; // 15 minut
const MAX_FAILED_ATTEMPTS = 8;

export function getClientIp(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }

  return headers.get("x-real-ip")?.trim() || "unknown";
}

export function hashIp(ip: string): string {
  const secret = process.env.SESSION_SECRET ?? "dev-only-change-me";
  return crypto
    .createHmac("sha256", secret)
    .update(ip)
    .digest("hex")
    .slice(0, 32);
}

export async function checkRateLimit(
  gallerySlug: string,
  ipHash: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const cutoff = Math.floor(Date.now() / 1000) - WINDOW_SECONDS;

  const rows = await db
    .select({
      count: sql<number>`count(*)`,
      oldest: sql<number | null>`min(${authAttempts.createdAt})`,
    })
    .from(authAttempts)
    .where(
      and(
        eq(authAttempts.gallerySlug, gallerySlug),
        eq(authAttempts.ipHash, ipHash),
        eq(authAttempts.succeeded, false),
        gte(authAttempts.createdAt, cutoff)
      )
    );

  const count = Number(rows[0]?.count ?? 0);
  if (count < MAX_FAILED_ATTEMPTS) {
    return { allowed: true, retryAfterSec: 0 };
  }

  const oldest = rows[0]?.oldest ?? Math.floor(Date.now() / 1000);
  const retryAfterSec = Math.max(1, oldest + WINDOW_SECONDS - Math.floor(Date.now() / 1000));
  return { allowed: false, retryAfterSec };
}

export async function recordAuthAttempt(params: {
  gallerySlug: string;
  ipHash: string;
  succeeded: boolean;
}): Promise<void> {
  await db.insert(authAttempts).values({
    gallerySlug: params.gallerySlug,
    ipHash: params.ipHash,
    succeeded: params.succeeded,
  });
}