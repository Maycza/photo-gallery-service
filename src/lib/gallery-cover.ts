export function getAutomaticCoverPhoto<T extends { width: number; height: number }>(
  photos: readonly T[]
): T | null {
  return photos.find((photo) => photo.width > photo.height) ?? photos[0] ?? null;
}
