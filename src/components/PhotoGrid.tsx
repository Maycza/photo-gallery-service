"use client";

import { useState } from "react";
import { DownloadButton } from "./DownloadButton";
import { PhotoLightbox, type GalleryPhotoItem } from "./PhotoLightbox";

type Props = {
  slug: string;
  title: string;
  photos: GalleryPhotoItem[];
  allowDownloads: boolean;
  watermarkEnabled: boolean;
};

export function PhotoGrid({
  slug,
  title,
  photos,
  allowDownloads,
  watermarkEnabled,
}: Props) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  return (
    <main className="mx-auto min-h-dvh max-w-7xl px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">{title}</h1>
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

      {photos.length === 0 ? (
        <p className="py-16 text-center text-sm text-neutral-400">
          Ten folder nie ma jeszcze gotowych zdjęć.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {photos.map((photo, index) => {
            const aspect =
              photo.width > 0 && photo.height > 0
                ? `${photo.width} / ${photo.height}`
                : "4 / 3";

            return (
              <li key={photo.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  style={{ aspectRatio: aspect }}
                  className="group relative block w-full overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-white"
                >
                  <img
                    src={`/api/photos/${photo.id}/file?variant=thumb`}
                    alt={photo.filenameOrig}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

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