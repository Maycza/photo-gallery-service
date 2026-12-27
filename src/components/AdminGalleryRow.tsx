"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = {
  gallery: {
    id: string;
    slug: string;
    title: string;
    albumDate: string | null;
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
  const [albumDate, setAlbumDate] = useState(gallery.albumDate ?? "");
  const [allowDownloads, setAllowDownloads] = useState(gallery.allowDownloads);
  const [watermarkEnabled, setWatermarkEnabled] = useState(gallery.watermarkEnabled);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/galleries/${gallery.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility,
          albumDate: albumDate || null,
          allowDownloads,
          watermarkEnabled,
          ...(password.trim() ? { password: password.trim() } : {}),
        }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ type: "err", text: data.error ?? "Błąd zapisu." });
        return;
      }

      setPassword("");
      setMessage({ type: "ok", text: "Zapisano." });
      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Błąd połączenia z serwerem." });
    } finally {
      setSaving(false);
    }
  }

  async function removeAlbum() {
    const confirmed = window.confirm(
      `Usunąć album „${gallery.title}” razem ze wszystkimi zdjęciami (${photoCount})? Tej operacji nie da się cofnąć.`
    );
    if (!confirmed) return;

    setDeleting(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/galleries/${gallery.id}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ type: "err", text: data.error ?? "Nie udało się usunąć albumu." });
        return;
      }

      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Błąd połączenia z serwerem." });
    } finally {
      setDeleting(false);
    }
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
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/${gallery.id}`}
            className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800"
          >
            Zdjęcia
          </Link>
          <Link
            href={`/g/${gallery.slug}`}
            target="_blank"
            className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800"
          >
            Otwórz link
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          Data albumu
          <input
            type="date"
            value={albumDate}
            onChange={(e) => setAlbumDate(e.target.value)}
            className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
          />
          <span>Puste pole przywraca datę utworzenia.</span>
        </label>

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || deleting}
            className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-neutral-200 disabled:opacity-50"
          >
            {saving ? "Zapisywanie…" : "Zapisz zmiany"}
          </button>
          {message && (
            <span
              className={`text-sm ${
                message.type === "err" ? "text-red-400" : "text-emerald-400"
              }`}
            >
              {message.text}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void removeAlbum()}
          disabled={deleting || saving}
          className="rounded-lg border border-red-900/70 px-3.5 py-2 text-sm text-red-400 hover:bg-red-950/60 disabled:opacity-50"
        >
          {deleting ? "Usuwanie…" : "Usuń album"}
        </button>
      </div>
    </div>
  );
}