"use client";

import { useEffect } from "react";
import { DownloadButton } from "./DownloadButton";

export type GalleryPhotoItem = {
  id: string;
  filenameOrig: string;
  width: number;
  height: number;
};

type Props = {
  photos: GalleryPhotoItem[];
  activeIndex: number | null;
  allowDownloads: boolean;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
};

export function PhotoLightbox({
  photos,
  activeIndex,
  allowDownloads,
  onClose,
  onChangeIndex,
}: Props) {
  const total = photos.length;
  const photo = activeIndex !== null ? photos[activeIndex] : null;

  useEffect(() => {
    if (activeIndex === null || total === 0) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") {
        onChangeIndex(((activeIndex ?? 0) + 1) % total);
      }
      if (e.key === "ArrowLeft") {
        onChangeIndex(((activeIndex ?? 0) - 1 + total) % total);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, total, onClose, onChangeIndex]);

  if (!photo || activeIndex === null) return null;

  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.filenameOrig}
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950/95 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-4 border-b border-neutral-800 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">
            {photo.filenameOrig}
          </p>
          <p className="text-xs text-neutral-400">
            {activeIndex + 1} / {total}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {allowDownloads && (
            <DownloadButton
              href={`/api/photos/${photo.id}/file?variant=orig&download=1`}
              label="Pobierz oryginał"
              variant="primary"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-700 px-3 py-2 text-sm text-neutral-200 hover:bg-neutral-800"
          >
            Zamknij
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        {total > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex(prevIndex)}
            aria-label="Poprzednie zdjęcie"
            className="absolute left-3 z-10 rounded-full border border-neutral-700 bg-neutral-900/90 px-3 py-2 text-white hover:bg-neutral-800"
          >
            ‹
          </button>
        )}

        <img
          src={`/api/photos/${photo.id}/file?variant=preview`}
          alt={photo.filenameOrig}
          className="max-h-full max-w-full rounded-lg object-contain select-none"
        />

        {total > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex(nextIndex)}
            aria-label="Następne zdjęcie"
            className="absolute right-3 z-10 rounded-full border border-neutral-700 bg-neutral-900/90 px-3 py-2 text-white hover:bg-neutral-800"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}