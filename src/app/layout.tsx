import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Galeria zdjęć",
  description: "Prywatna, self-hosted galeria dla klientów.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className="dark">
      <body className="min-h-dvh bg-neutral-950 text-neutral-100 antialiased">
        {children}
      </body>
    </html>
  );
}