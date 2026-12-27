"use client";

type Props = {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
};

export function DownloadButton({ href, label, variant = "secondary" }: Props) {
  const styles =
    variant === "primary"
      ? "bg-white text-neutral-950 hover:bg-neutral-200"
      : "border border-neutral-700 bg-neutral-900 text-neutral-100 hover:bg-neutral-800";

  return (
    <a
      href={href}
      download
      className={`inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium transition ${styles}`}
    >
      {label}
    </a>
  );
}