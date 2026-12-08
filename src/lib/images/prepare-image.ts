/** Turns a picked photo into a WebP small enough for upload. */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png"];
/** The file input's accept list, HEIC and HEIF included. */
export const IMAGE_INPUT_ACCEPT = "image/webp,image/jpeg,image/png,image/heic,image/heif,.heic,.heif";

export function todayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00`);
  const [year, month, day] = value.split("-").map(Number);
  return parsed.getFullYear() === year && parsed.getMonth() + 1 === month && parsed.getDate() === day;
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

export async function resizeImage(file: File, maxSide = 1600): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas-unavailable");
    const initialScale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    let blob: Blob | null = null;

    for (let scale = initialScale; scale >= initialScale * 0.35; scale *= 0.85) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
        const candidate = await canvasBlob(canvas, quality);
        if (!candidate || candidate.type !== "image/webp") {
          throw new Error("webp-conversion-failed");
        }
        if (candidate.size <= MAX_IMAGE_BYTES) {
          blob = candidate;
          break;
        }
      }
      if (blob) break;
    }
    if (!blob || blob.type !== "image/webp" || blob.size > MAX_IMAGE_BYTES) {
      throw new Error("webp-conversion-failed");
    }

    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "screenshot"}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

export function isHeicFile(file: File): boolean {
  const type = file.type.toLowerCase();
  const extension = file.name.toLowerCase().match(/\.(heic|heif)$/)?.[1];
  return type.startsWith("image/heic") || type.startsWith("image/heif") || Boolean(extension);
}

export async function decodeHeic(file: File): Promise<Blob> {
  const { heicTo } = await import("heic-to");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
}

/** Whether the browser can take this file, by type or by HEIC/HEIF name. */
export function isAcceptedImage(file: File): boolean {
  return ACCEPTED_IMAGE_TYPES.includes(file.type) || isHeicFile(file);
}

/** Decodes HEIC/HEIF if needed, then resizes to WebP. */
export async function prepareImage(file: File, maxSide?: number): Promise<File> {
  const decoded = isHeicFile(file) ? await decodeHeic(file) : file;
  const decodedFile = new File([decoded], file.name.replace(/\.(heic|heif)$/i, ".jpg"), {
    type: decoded.type || (isHeicFile(file) ? "image/jpeg" : file.type),
    lastModified: file.lastModified,
  });
  return resizeImage(decodedFile, maxSide);
}
