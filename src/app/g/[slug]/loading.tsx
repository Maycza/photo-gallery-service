export default function GalleryLoading() {
  return (
    <main className="mx-auto min-h-dvh max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 h-16 w-64 animate-pulse rounded-xl bg-neutral-900" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="aspect-[4/3] animate-pulse rounded-xl bg-neutral-900"
          />
        ))}
      </div>
    </main>
  );
}