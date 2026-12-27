"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = {
  gallery: {
    id: string;
    slug: string;
    title: string;
    visibility: "public" | "private";
    passwordVersion: number;
    allowDownloads: boolean;
    watermarkEnabled: boolean;
  };
  photoCount: number;
  errorCount: number;
};

export function AdminGalleryRow({ gallery, photoCount, errorCount }: Props) {
  const router = useRouter();
  const [visibility, setVisibility] = useState(gallery.visibility);
  const [allowDownloads, setAllowDownloads] = useState(gallery.allowDownloads);
  const [watermarkEnabled, setWatermarkEnabled] = useState(gallery.watermarkEnabled);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);

    const res = await fetch(`/api/admin/galleries/${gallery.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visibility,
        allowDownloads,
        watermarkEnabled,
        ...(password.trim() ? { password: password.trim() } : {}),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setSaving(false);

    if (!res.ok) {
      setMessage(data.error ?? "Błąd zapisu.");
      return;
    }

    setPassword("");
    setMessage("Zapisano.");
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/admin/${gallery.id}`}
            className="text-lg font-semibold text-white hover:underline"
          >
            {gallery.title}
          </Link>
          <p className="text-xs text-neutral-400">
            /g/{gallery.slug} • {photoCount} zdjęć • błędy: {errorCount} • v
            {gallery.passwordVersion}
          </p>
        </div>
        <Link
          href={`/g/${gallery.slug}`}
          target="_blank"
          className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800"
        >
          Otwórz link
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={visibility === "public"}
          placeholder="Nowe hasło (opcjonalnie)"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white disabled:opacity-40"
        />

        <label className="flex items-center gap-2 text-sm text-neutral-200">
          <input
            type="checkbox"
            checked={allowDownloads}
            onChange={(e) => setAllowDownloads(e.target.checked)}
          />
          Pobieranie (orig/ZIP)
        </label>

        <label className="flex items-center gap-2 text-sm text-neutral-200">
          <input
            type="checkbox"
            checked={watermarkEnabled}
            onChange={(e) => setWatermarkEnabled(e.target.checked)}
          />
          Znak wodny
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-neutral-200 disabled:opacity-50"
        >
          {saving ? "Zapisywanie…" : "Zapisz zmiany"}
        </button>
        {message && <span className="text-sm text-neutral-300">{message}</span>}
      </div>
    </div>
  );
}