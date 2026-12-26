import crypto from "node:crypto";
import { db, galleries } from "./index";

async function main() {
  const demoSlug = "demo-publiczny";

  await db
    .insert(galleries)
    .values({
      id: crypto.randomUUID(),
      slug: demoSlug,
      title: "Galeria testowa (publiczna)",
      visibility: "public",
      passwordHash: null,
      passwordVersion: 1,
      allowDownloads: false,
      watermarkEnabled: false,
    })
    .onConflictDoNothing({ target: galleries.slug });

  console.log(`Seed OK. Sprawdź album: /g/${demoSlug}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });