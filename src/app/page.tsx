import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 sm:p-10">
        <p className="text-xs uppercase tracking-widest text-neutral-400">
          Self-hosted gallery
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-white">
          Prywatne galerie klientów
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-400">
          Ten serwer obsługuje foldery zdjęć pod adresem{" "}
          <code className="rounded bg-neutral-950 px-1.5 py-0.5 text-neutral-200">
            /g/twoj-folder
          </code>
          . Foldery prywatne są chronione hasłem, a nowe albumy wrzucasz skryptem
          importu.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/admin"
            className="rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200"
          >
            Panel administratora
          </Link>
        </div>
      </div>
    </main>
  );
}