import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createAdminSessionToken,
  getAdminCookieConfig,
  verifyAdminPassword,
} from "@/src/lib/admin-auth";

const schema = z.object({
  password: z.string().min(1).max(256),
});

export async function POST(request: Request) {
  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });
  }

  if (!process.env.ADMIN_PASSWORD_HASH) {
    return NextResponse.json(
      { error: "Brak ADMIN_PASSWORD_HASH w konfiguracji." },
      { status: 500 }
    );
  }

  if (!verifyAdminPassword(body.password)) {
    return NextResponse.json({ error: "Złe hasło administratora." }, { status: 401 });
  }

  const cookie = getAdminCookieConfig();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie.name, createAdminSessionToken(), cookie.options);
  return res;
}

export async function DELETE() {
  const cookie = getAdminCookieConfig();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
  return res;
}