"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { getAutomaticCoverPhoto } from "@/src/lib/gallery-cover";
import { PhotoSelectionIndicator } from "./PhotoSelectionIndicator";

type PhotoItem = {
  id: string;
  filenameOrig: string;
  width: number;
  height: number;
  bytesOrig: number;
  status: "pending" | "ready" | "error";
};

type Props = {
  galleryId: string;
  coverPhotoId: string | null;
  photos: PhotoItem[];
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminGalleryPhotos({ galleryId, coverPhotoId, photos }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(
    () => new Set()
  );
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const automaticCoverPhoto = coverPhotoId
    ? null
    : getAutomaticCoverPhoto(photos.filter((photo) => photo.status === "ready"));
  const displayedCoverPhotoId = coverPhotoId ?? automaticCoverPhoto?.id ?? null;

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    setMessage(null);

    let okCount = 0;
    const errors: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadProgress(`Wgrywanie ${i + 1}/${files.length}: ${file.name}`);

        const formData = new FormData();
        formData.append("files", file);

        try {
          const res = await fetch(`/api/admin/galleries/${galleryId}/photos`, {
            method: "POST",
            body: formData,
          });

          if (res.status === 401) {
            router.refresh();
            return;
          }

          const data = (await res.json().catch(() => ({}))) as {
            uploaded?: Array<{ id: string }>;
            failed?: Array<{ error?: string }>;
            error?: string;
          };

          if (res.ok && (data.uploaded?.length ?? 0) > 0) {
            okCount += 1;
          } else {
            const reason = data.failed?.[0]?.error ?? data.error ?? "Błąd uploadu.";
            errors.push(`${file.name}: ${reason}`);
          }
        } catch {
          errors.push(`${file.name}: błąd połączenia.`);
        }
      }
    } finally {
      setUploadProgress(null);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    }

    if (errors.length > 0) {
      setMessage({
        type: "err",
        text: `Dodano ${okCount}/${files.length}. Błędy: ${errors.join(" | ")}`,
      });
    } else {
      setMessage({ type: "ok", text: `Dodano ${okCount} zdjęć.` });
    }
  }

  async function handleDelete(photo: PhotoItem) {
    if (!window.confirm(`Usunąć zdjęcie „${photo.filenameOrig}”?`)) return;

    setDeletingId(photo.id);
    setMessage(null);

    try {
      const res = await fetch(
        `/api/admin/galleries/${galleryId}/photos/${photo.id}`,
        { method: "DELETE" }
      );

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ type: "err", text: data.error ?? "Nie udało się usunąć zdjęcia." });
        return;
      }

      setSelectedPhotoIds((current) => {
        const next = new Set(current);
        next.delete(photo.id);
        return next;
      });
      setMessage({ type: "ok", text: `Usunięto „${photo.filenameOrig}”.` });
      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Błąd połączenia z serwerem." });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSetCover(photoId: string | null) {
    setSavingCover(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/galleries/${galleryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverPhotoId: photoId }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ type: "err", text: data.error ?? "Nie udało się zmienić okładki." });
        return;
      }

      setMessage({ type: "ok", text: photoId ? "Zapisano zdjęcie okładkowe." : "Usunięto zdjęcie okładkowe." });
      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Błąd połączenia z serwerem." });
    } finally {
      setSavingCover(false);
    }
  }

  function togglePhotoSelection(photoId: string) {
    setSelectedPhotoIds((current) => {
      const next = new Set(current);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });
  }

  function toggleAllPhotos() {
    setSelectedPhotoIds((current) =>
      current.size === photos.length
        ? new Set()
        : new Set(photos.map((photo) => photo.id))
    );
  }

  async function handleBulkDelete() {
    const photoIds = Array.from(selectedPhotoIds);
    if (photoIds.length === 0) return;
    if (
      !window.confirm(
        `Usunąć zaznaczone zdjęcia (${photoIds.length})? Tej operacji nie da się cofnąć.`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/galleries/${galleryId}/photos`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoIds }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        deletedCount?: number;
      };
      if (!res.ok) {
        setMessage({
          type: "err",
          text: data.error ?? "Nie udało się usunąć zaznaczonych zdjęć.",
        });
        if (data.deletedCount) {
          setSelectedPhotoIds(new Set());
          setIsSelectionMode(false);
          router.refresh();
        }
        return;
      }

      setSelectedPhotoIds(new Set());
      setIsSelectionMode(false);
      setMessage({
        type: "ok",
        text: `Usunięto ${data.deletedCount ?? photoIds.length} zdjęć.`,
      });
      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Błąd połączenia z serwerem." });
    } finally {
      setBulkDeleting(false);
    }
  }

  const busy =
    Boolean(uploadProgress) || Boolean(deletingId) || bulkDeleting || savingCover;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5">
        <div>
          <h2 className="text-base font-semibold text-white">Dodaj zdjęcia do albumu</h2>
          <p className="text-xs text-neutral-400">
            Formaty: JPG, PNG, WebP, AVIF. Oryginały zapisują się w pełnej jakości bez znaku wodnego.
            {" "}Jeśli nie wskażesz okładki, automatycznie wybierane jest pierwsze zdjęcie poziome.
          </p>
        </div>

        <label
          className={`inline-flex cursor-pointer items-center rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-neutral-200 ${
            uploadProgress ? "pointer-events-none opacity-50" : ""
          }`}
        >
          <span>{uploadProgress ? "Wgrywanie…" : "Wybierz zdjęcia"}</span>
          <input
            ref={inputRef}
            type="file"
            multiple
            disabled={Boolean(uploadProgress)}
            accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />
        </label>
      </div>

      {uploadProgress && (
        <p className="rounded-lg border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-200">
          {uploadProgress}
        </p>
      )}

      {message && (
        <p
          className={`rounded-lg border px-4 py-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-900/70 bg-emerald-950/40 text-emerald-300"
              : "border-red-900/70 bg-red-950/40 text-red-300"
          }`}
        >
          {message.text}
        </p>
      )}

      {photos.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-10 text-center text-sm text-neutral-400">
          Ten album jest jeszcze pusty. Wybierz zdjęcia powyżej, żeby je dodać.
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            {isSelectionMode ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={toggleAllPhotos}
                    className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {selectedPhotoIds.size === photos.length
                      ? "Odznacz wszystkie"
                      : "Zaznacz wszystkie"}
                  </button>
                  <span className="text-sm text-neutral-400">
                    Zaznaczono: {selectedPhotoIds.size}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy || selectedPhotoIds.size === 0}
                    onClick={() => void handleBulkDelete()}
                    className="rounded-lg border border-red-900/70 px-3.5 py-2 text-sm text-red-400 hover:bg-red-950/60 disabled:opacity-50"
                  >
                    {bulkDeleting
                      ? "Usuwanie…"
                      : `Usuń zaznaczone${selectedPhotoIds.size ? ` (${selectedPhotoIds.size})` : ""}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setIsSelectionMode(false);
                      setSelectedPhotoIds(new Set());
                    }}
                    className="text-sm text-neutral-400 underline underline-offset-4 hover:text-white disabled:opacity-50"
                  >
                    Zakończ zaznaczanie
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsSelectionMode(true)}
                className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-50"
              >
                Zaznacz zdjęcia
              </button>
            )}
          </div>

          <div className="columns-2 gap-4 sm:columns-3 md:columns-4 xl:columns-5">
            {photos.map((p) => (
              <div
                key={p.id}
                className="mb-4 inline-block w-full break-inside-avoid"
              >
                <div
                  className={`overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 ${
                    selectedPhotoIds.has(p.id) ? "ring-2 ring-white" : ""
                  }`}
                >
                  <div className="relative">
                    {p.status === "ready" ? (
                      <img
                        src={`/api/admin/galleries/${galleryId}/photos/${p.id}/thumb`}
                        alt={p.filenameOrig}
                        loading="lazy"
                        style={{
                          aspectRatio:
                            p.width > 0 && p.height > 0
                              ? `${p.width} / ${p.height}`
                              : "4 / 3",
                        }}
                        className="block h-auto w-full bg-neutral-950 object-contain"
                      />
                    ) : (
                      <div className="flex aspect-square items-center justify-center bg-neutral-950 text-xs text-neutral-400">
                        <span
                          className={
                            p.status === "error"
                              ? "text-red-400"
                              : "text-amber-400"
                          }
                        >
                          {p.status}
                        </span>
                      </div>
                    )}
                    {displayedCoverPhotoId === p.id && (
                      <span className="absolute left-2 top-2 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-950">
                        {coverPhotoId ? "Okładka" : "Okładka automatyczna"}
                      </span>
                    )}
                    {isSelectionMode && (
                      <button
                        type="button"
                        onClick={() => togglePhotoSelection(p.id)}
                        aria-pressed={selectedPhotoIds.has(p.id)}
                        aria-label={`${selectedPhotoIds.has(p.id) ? "Odznacz" : "Zaznacz"} zdjęcie ${p.filenameOrig}`}
                        disabled={busy}
                        className="absolute inset-0 z-10 flex items-start justify-end p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <PhotoSelectionIndicator
                          selected={selectedPhotoIds.has(p.id)}
                        />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 p-3">
                    <p
                      className="truncate text-xs font-medium text-neutral-100"
                      title={p.filenameOrig}
                    >
                      {p.filenameOrig}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400">
                      <span>
                        {p.width}×{p.height} • {formatBytes(p.bytesOrig)}
                      </span>
                      <span
                        className={
                          p.status === "ready"
                            ? "text-emerald-400"
                            : p.status === "error"
                              ? "text-red-400"
                              : "text-amber-400"
                        }
                      >
                        {p.status}
                      </span>
                    </div>

                    {p.status === "ready" && (
                      <button
                        type="button"
                        disabled={busy || coverPhotoId === p.id}
                        onClick={() => void handleSetCover(p.id)}
                        className="w-full rounded-lg border border-neutral-700 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-50"
                      >
                        {coverPhotoId === p.id
                          ? "Aktualna okładka"
                          : "Ustaw jako okładkę"}
                      </button>
                    )}

                    {coverPhotoId === p.id && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSetCover(null)}
                        className="w-full rounded-lg border border-neutral-700 py-1.5 text-xs text-neutral-400 hover:bg-neutral-800 disabled:opacity-50"
                      >
                        Przywróć wybór automatyczny
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(p)}
                      className="w-full rounded-lg border border-red-900/70 py-1.5 text-xs text-red-400 hover:bg-red-950/60 disabled:opacity-50"
                    >
                      {deletingId === p.id ? "Usuwanie…" : "Usuń"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}