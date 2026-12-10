/**
 * Shrinks a phone photo in the browser before it is uploaded, so a receipt
 * photographed with the camera (often 6–12MB) fits under the 5MB server limit.
 *
 * - PDFs and anything that is not an image are returned untouched.
 * - Small JPEG/PNG/WebP files (screenshots) are returned untouched, so they stay sharp.
 * - Anything else the browser can decode (big photos; HEIC on Safari) is redrawn
 *   as a JPEG, at most MAX_SIDE pixels on its longest side.
 * - If the browser cannot decode it, the original is returned and the server
 *   decides (it converts HEIC itself).
 */

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
/** Leave headroom under the server limit for the multipart envelope. */
const TARGET_BYTES = 4.5 * 1024 * 1024;
const MAX_SIDE = 2400;
const WEB_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function isImage(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(file.name);
}

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to <img>, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function shrinkReceiptImage(file: File): Promise<File> {
  if (!isImage(file)) return file;
  if (WEB_IMAGE_TYPES.includes(file.type) && file.size <= TARGET_BYTES) return file;

  let source: Awaited<ReturnType<typeof decode>>;
  try {
    source = await decode(file);
  } catch {
    return file;
  }

  let side = MAX_SIDE;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, side / Math.max(source.width, source.height));
      const w = Math.max(1, Math.round(source.width * scale));
      const h = Math.max(1, Math.round(source.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      // White under transparent PNGs, which JPEG would otherwise turn black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(source, 0, 0, w, h);
      const blob = await toJpeg(canvas, attempt === 0 ? 0.85 : 0.75);
      if (blob && blob.size <= TARGET_BYTES) {
        const base = file.name.replace(/\.[^.]+$/, "") || "receipt";
        return new File([blob], `${base}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
      }
      side = Math.round(side * 0.75);
    }
  } finally {
    if ("close" in source && typeof source.close === "function") source.close();
  }
  return file;
}
