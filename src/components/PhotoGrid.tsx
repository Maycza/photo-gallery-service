"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DownloadButton } from "./DownloadButton";
import { PhotoSelectionIndicator } from "./PhotoSelectionIndicator";
import { PhotoLightbox, type GalleryPhotoItem } from "./PhotoLightbox";

type LayoutPhoto = {
  photo: GalleryPhotoItem;
  index: number;
  aspect: number;
  width: number;
};

type LayoutRow = {
  height: number;
  photos: LayoutPhoto[];
};

const ROW_GAP = 12;
const TARGET_ROW_HEIGHT = 300;
const MAX_PHOTOS_PER_ROW = 7;

function getJustifiedRows(
  photos: GalleryPhotoItem[],
  containerWidth: number
): LayoutRow[] {
  const width = Math.max(containerWidth, 1);
  const rows: LayoutRow[] = [];
  let pending: Array<Omit<LayoutPhoto, "width">> = [];
  let aspectTotal = 0;

  function finishRow(items: Array<Omit<LayoutPhoto, "width">>, isLast: boolean) {
    const totalAspect = items.reduce((total, item) => total + item.aspect, 0);
    const availableWidth = width - ROW_GAP * (items.length - 1);
    const naturalHeight = availableWidth / totalAspect;
    const maxLastRowHeight =
      rows.length > 0
        ? Math.min(rows[rows.length - 1].height, TARGET_ROW_HEIGHT * 1.5)
        : TARGET_ROW_HEIGHT;
    const height = isLast
      ? Math.min(maxLastRowHeight, naturalHeight)
      : naturalHeight;
    const photoWidth = isLast ? totalAspect * height : availableWidth;

    rows.push({
      height,
      photos: items.map((item) => ({
        ...item,
        width: (photoWidth * item.aspect) / totalAspect,
      })),
    });
  }

  photos.forEach((photo, index) => {
    const aspect =
      photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 4 / 3;
    pending.push({ photo, index, aspect });
    aspectTotal += aspect;

    if (pending.length < 2) return;

    const candidateHeight =
      (width - ROW_GAP * (pending.length - 1)) / aspectTotal;
    if (candidateHeight >= TARGET_ROW_HEIGHT) {
      if (pending.length >= MAX_PHOTOS_PER_ROW) {
        finishRow(pending, false);
        pending = [];
        aspectTotal = 0;
      }
      return;
    }

    const last = pending[pending.length - 1];
    const previousItems = pending.slice(0, -1);
    const previousAspect = aspectTotal - last.aspect;
    const previousHeight =
      (width - ROW_GAP * (previousItems.length - 1)) / previousAspect;

    if (
      Math.abs(previousHeight - TARGET_ROW_HEIGHT) <=
      Math.abs(candidateHeight - TARGET_ROW_HEIGHT)
    ) {
      finishRow(previousItems, false);
      pending = [last];
      aspectTotal = last.aspect;
    } else {
      finishRow(pending, false);
      pending = [];
      aspectTotal = 0;
    }
  });

  if (pending.length > 0) {
    finishRow(pending, true);
  }

  return rows;
}

type Props = {
  slug: string;
  title: string;
  coverPhotoId: string | null;
  date: string;
  photos: GalleryPhotoItem[];
  allowDownloads: boolean;
  watermarkEnabled: boolean;
};

export function PhotoGrid({
  slug,
  title,
  coverPhotoId,
  date,
  photos,
  allowDownloads,
  watermarkEnabled,
}: Props) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(
    () => new Set()
  );
  const [containerWidth, setContainerWidth] = useState(1200);
  const photosListRef = useRef<HTMLUListElement | null>(null);
  const justifiedRows = getJustifiedRows(photos, containerWidth);
  const selectedPhotoIdList = Array.from(selectedPhotoIds);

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

  function exitSelectionMode() {
    setIsSelectionMode(false);
    setSelectedPhotoIds(new Set());
  }

  useEffect(() => {
    const element = photosListRef.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <main className="min-h-dvh">
      <section className="relative flex min-h-dvh items-end overflow-hidden bg-neutral-900">
        {coverPhotoId && (
          <img
            src={`/api/photos/${coverPhotoId}/file?variant=preview`}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

        <Link
          href="/"
          className="absolute left-4 top-5 z-10 rounded-full border border-white/20 bg-black/30 px-4 py-2 text-sm text-white backdrop-blur-sm transition hover:bg-black/50 sm:left-8 sm:top-8"
        >
          ← Albumy
        </Link>

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-16 pt-32 sm:px-10 sm:pb-20">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-white/75">
            {date}
          </p>
          <h1 className="mt-3 max-w-4xl text-4xl font-semibold leading-tight text-white sm:text-6xl">
            {title}
          </h1>
          <a
            href="#album-photos"
            className="mt-8 inline-flex items-center gap-2 text-sm text-white/80 transition hover:text-white"
          >
            Zobacz zdjęcia
            <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section
        id="album-photos"
        className="mx-auto w-[90vw] max-w-none scroll-mt-6 py-10 sm:py-14"
      >
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-6">
          <div>
            <h2 className="text-2xl font-semibold text-white sm:text-3xl">
              {title}
            </h2>
            <p className="mt-1 text-sm text-neutral-400">
              {photos.length} {photos.length === 1 ? "zdjęcie" : "zdjęć"}
              {watermarkEnabled ? " • podgląd ze znakiem wodnym" : ""}
            </p>
          </div>

          {allowDownloads && photos.length > 0 && (
            <DownloadButton
              href={`/api/galleries/${slug}/zip`}
              label="Pobierz cały folder (ZIP)"
              variant="primary"
            />
          )}
        </header>

        {allowDownloads && photos.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-3">
            {!isSelectionMode ? (
              <button
                type="button"
                onClick={() => setIsSelectionMode(true)}
                className="rounded-lg border border-neutral-700 px-3.5 py-2 text-sm text-neutral-200 transition hover:bg-neutral-800"
              >
                Zaznacz zdjęcia
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleAllPhotos}
                  className="rounded-lg border border-neutral-700 px-3.5 py-2 text-sm text-neutral-200 transition hover:bg-neutral-800"
                >
                  {selectedPhotoIds.size === photos.length
                    ? "Odznacz wszystkie"
                    : "Zaznacz wszystkie"}
                </button>
                <span className="text-sm text-neutral-400">
                  Zaznaczono: {selectedPhotoIds.size}
                </span>
                {selectedPhotoIds.size > 0 && (
                  <>
                    <form
                      method="post"
                      action={`/api/galleries/${slug}/zip`}
                      className="contents"
                    >
                      <input
                        type="hidden"
                        name="photoIds"
                        value={selectedPhotoIdList.join(",")}
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200"
                      >
                        Pobierz zaznaczone ({selectedPhotoIds.size})
                      </button>
                    </form>
                    <button
                      type="button"
                      onClick={() => setSelectedPhotoIds(new Set())}
                      className="text-sm text-neutral-400 underline underline-offset-4 hover:text-white"
                    >
                      Wyczyść zaznaczenie
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  className="text-sm text-neutral-400 underline underline-offset-4 hover:text-white"
                >
                  Zakończ zaznaczanie
                </button>
              </>
            )}
          </div>
        )}

        {photos.length === 0 ? (
          <p className="py-16 text-center text-sm text-neutral-400">
            Ten folder nie ma jeszcze gotowych zdjęć.
          </p>
        ) : (
          <ul ref={photosListRef} className="space-y-3">
            {justifiedRows.map((row) => (
              <li key={row.photos[0].photo.id} className="flex gap-3">
                {row.photos.map(({ photo, index, width }) => (
                  <div
                    key={photo.id}
                    style={{ width, height: row.height }}
                    className="relative shrink-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        isSelectionMode
                          ? togglePhotoSelection(photo.id)
                          : setActiveIndex(index)
                      }
                      aria-pressed={
                        isSelectionMode
                          ? selectedPhotoIds.has(photo.id)
                          : undefined
                      }
                      aria-label={
                        isSelectionMode
                          ? `${selectedPhotoIds.has(photo.id) ? "Odznacz" : "Zaznacz"} zdjęcie ${photo.filenameOrig}`
                          : `Otwórz zdjęcie ${photo.filenameOrig}`
                      }
                      className="group absolute inset-0 block h-full w-full focus:outline-none focus:ring-2 focus:ring-white"
                    >
                      <img
                        src={`/api/photos/${photo.id}/file?variant=preview`}
                        alt={photo.filenameOrig}
                        loading="lazy"
                        className="h-full w-full object-contain transition-opacity duration-300 group-hover:opacity-90"
                      />
                      {isSelectionMode && (
                        <PhotoSelectionIndicator
                          selected={selectedPhotoIds.has(photo.id)}
                          className="absolute right-3 top-3"
                        />
                      )}
                    </button>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PhotoLightbox
        photos={photos}
        activeIndex={activeIndex}
        allowDownloads={allowDownloads}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </main>
  );
}