import { MAX_PHOTO_BYTES } from "./photo-slots";

/** Longest side kept: enough for a full-width picture on a large screen. */
const MAX_SIDE = 2560;

/** Size that fits MAX_SIDE, never enlarged. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Phone pictures weigh 5 to 15 MB: they are made smaller in the browser, before sending.
 * Drawing them again also drops hidden data such as the place where they were taken.
 * Throws when the browser cannot read the file as a picture.
 */
export async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.fillStyle = "#141414"; // behind transparent pictures
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    for (const quality of [0.85, 0.7, 0.5]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      // Room for the rest of the request under the hosting limit.
      if (blob && blob.size < MAX_PHOTO_BYTES * 0.9) return blob;
    }
    throw new Error("still too large");
  } finally {
    bitmap.close();
  }
}
