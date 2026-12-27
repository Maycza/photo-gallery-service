export function formatGalleryDate(createdAt: number, albumDate: string | null) {
  const date = albumDate
    ? new Date(`${albumDate}T12:00:00.000Z`)
    : new Date(createdAt * 1000);

  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Warsaw",
  }).format(date);
}
