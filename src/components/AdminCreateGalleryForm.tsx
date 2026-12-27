"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type CreatedInfo = { id: string; title: string };

export function AdminCreateGalleryForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [password, setPassword] = useState("");
  const [allowDownloads, setAllowDownloads] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedInfo | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setCreated(null);

    try {
      const res = await fetch("/api/admin/galleries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug: slug.trim() || undefined,
          visibility,
          password: visibility === "private" ? password : undefined,
          allowDownloads,
        }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        gallery?: CreatedInfo;
      };

      if (!res.ok || !data.gallery) {
        setError(data.error ?? "Nie udało się utworzyć albumu.");
        return;
      }

      setTitle("");
      setSlug("");
      setPassword("");
      setCreated(data.gallery);
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="mb-8 rounded-xl border border-neutral-800 bg-neutral-900 p-5">
      <h2 className="mb-4 text-lg font-semibold text-white">Nowy album</h2>

      <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nazwa albumu (np. Sesja wiosenna)"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500"
        />

        <input
          type="text"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="Slug (opcjonalnie)"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500"
        />

        <select
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as "public" | "private")}
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
        >
          <option value="private">private (hasło)</option>
          <option value="public">public (otwarty)</option>
        </select>

        <input
          type="password"
          required={visibility === "private"}
          disabled={visibility === "public"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Hasło albumu"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500 disabled:opacity-40"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
          <label className="flex items-center gap-2 text-sm text-neutral-200">
            <input
              type="checkbox"
              checked={allowDownloads}
              onChange={(e) => setAllowDownloads(e.target.checked)}
            />
            Pobieranie (orig/ZIP)
          </label>

          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-neutral-200 disabled:opacity-50"
          >
            {creating ? "Tworzenie…" : "Dodaj album"}
          </button>
        </div>
      </form>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {created && (
        <p className="mt-3 text-sm text-emerald-400">
          Utworzono album „{created.title}”.{" "}
          <Link href={`/admin/${created.id}`} className="underline hover:text-emerald-300">
            Dodaj zdjęcia →
          </Link>
        </p>
      )}
    </section>
  );
}