import sharp from "sharp";

export interface ProcessedImageVariants {
  width: number;
  height: number;
  thumbBuffer: Buffer;
  previewBuffer: Buffer;
  watermarkBuffer: Buffer | null;
}

function createWatermarkSvg(text: string): Buffer {
  const safeText = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

  return Buffer.from(
    `<svg width="640" height="120" xmlns="http://www.w3.org/2000/svg">
      <text
        x="50%"
        y="50%"
        dominant-baseline="middle"
        text-anchor="middle"
        fill="rgba(255,255,255,0.45)"
        font-family="Arial, sans-serif"
        font-size="36"
        font-weight="600"
      >${safeText}</text>
    </svg>`,
    "utf8"
  );
}

export async function processPhotoVariants(params: {
  sourceBuffer: Buffer;
  watermarkEnabled: boolean;
  watermarkText?: string;
}): Promise<ProcessedImageVariants> {
  const rotated = sharp(params.sourceBuffer, { failOn: "none" }).rotate();
  const meta = await rotated.metadata();

  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  const thumbBuffer = await sharp(params.sourceBuffer, { failOn: "none" })
    .rotate()
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();

  const previewBuffer = await sharp(params.sourceBuffer, { failOn: "none" })
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();

  let watermarkBuffer: Buffer | null = null;
  if (params.watermarkEnabled) {
    const label = params.watermarkText?.trim() || "PREVIEW";
    const svg = createWatermarkSvg(label);

    watermarkBuffer = await sharp(previewBuffer)
      .composite([{ input: svg, gravity: "center" }])
      .webp({ quality: 82 })
      .toBuffer();
  }

  return {
    width,
    height,
    thumbBuffer,
    previewBuffer,
    watermarkBuffer,
  };
}

export function detectMimeTypeFromKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}