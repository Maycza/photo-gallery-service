import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, galleries } from "@/src/db";
import { isAdminAuthenticated } from "@/src/lib/admin-auth";
import { hashPassword } from "@/src/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const createSchema = z.object({
  title: z.string().trim().min(1, "Podaj nazwę albumu.").max(160),
  slug: z.string().trim().max(120).optional(),
  visibility: z.enum(["public", "private"]).default("private"),
  password: z.string().max(256).optional(),
  allowDownloads: z.boolean().default(true),
});

function slugify(input: string): string {
  const map: Record<string, string> = {
    ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z",
    Ą: "a", Ć: "c", Ę: "e", Ł: "l", Ń: "n", Ó: "o", Ś: "s", Ź: "z", Ż: "z",
  };
  return input
    .trim()
    .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, (ch) => map[ch] ?? ch)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }

  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe dane formularza." }, { status: 400 });
  }

  const slug = body.slug ? slugify(body.slug) : slugify(body.title);
  if (!slug || !SLUG_RE.test(slug)) {
    return NextResponse.json(
      { error: "Nieprawidłowy slug (użyj liter, cyfr i myślników)." },
      { status: 400 }
    );
  }

  const trimmedPassword = body.password?.trim() ?? "";
  if (body.visibility === "private" && trimmedPassword.length === 0) {
    return NextResponse.json(
      { error: "Album prywatny wymaga podania hasła." },
      { status: 400 }
    );
  }

  const existing = await db
    .select({ id: galleries.id })
    .from(galleries)
    .where(eq(galleries.slug, slug))
    .limit(1);

  if (existing[0]) {
    return NextResponse.json(
      { error: `Album o slugu "${slug}" już istnieje.` },
      { status: 409 }
    );
  }

  const newGallery = {
    id: crypto.randomUUID(),
    slug,
    title: body.title,
    visibility: body.visibility,
    passwordHash:
      body.visibility === "private" ? hashPassword(trimmedPassword) : null,
    passwordVersion: 1,
    expiresAt: null,
    allowDownloads: body.allowDownloads,
    watermarkEnabled: false,
  };

  try {
    await db.insert(galleries).values(newGallery);
  } catch (err) {
    const code = String(
      (err as { code?: unknown; cause?: { code?: unknown } })?.code ??
        (err as { cause?: { code?: unknown } })?.cause?.code ??
        ""
    );
    if (code.startsWith("SQLITE_CONSTRAINT")) {
      return NextResponse.json(
        { error: `Album o slugu "${slug}" już istnieje.` },
        { status: 409 }
      );
    }
    throw err;
  }

  return NextResponse.json(
    {
      gallery: {
        id: newGallery.id,
        slug: newGallery.slug,
        title: newGallery.title,
        visibility: newGallery.visibility,
        allowDownloads: newGallery.allowDownloads,
        watermarkEnabled: newGallery.watermarkEnabled,
        passwordVersion: newGallery.passwordVersion,
      },
    },
    { status: 201 }
  );
}