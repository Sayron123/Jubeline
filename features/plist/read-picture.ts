import { encode, FILE_MAX, isPhoto, PIXELS_MAX, square } from "./picture";

const UNREADABLE = "That file can’t be opened as a picture. Try a JPEG, PNG or WebP.";
const TOO_LARGE = "That picture is too large. Choose a smaller one, or a screenshot of it.";

/**
 * Turns a chosen file into a small square picture. It is drawn again from its pixels, which leaves out everything
 * else in the file, such as the place a photo was taken. Nothing is uploaded here.
 */
export async function readPicture(file: File): Promise<{ picture: string } | { error: string }> {
  if (file.size > FILE_MAX) return { error: TOO_LARGE };
  let url = "";
  try {
    if (!isPhoto(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return { error: UNREADABLE };
    url = URL.createObjectURL(file);
    const img = new Image();
    // The size is known once it loads, before the memory for all pixels is needed.
    await new Promise((done, fail) => {
      img.onload = done;
      img.onerror = fail;
      img.src = url;
    });
    if (img.naturalWidth * img.naturalHeight > PIXELS_MAX) return { error: TOO_LARGE };
    await img.decode();
    const { x, y, side, px } = square(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, x, y, side, side, 0, 0, px, px);
    const picture = encode((type, quality) => {
      if (type === "image/jpeg") {
        // JPEG has no transparency and would make it black.
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, px, px);
      }
      return canvas.toDataURL(type, quality);
    });
    return picture ? { picture } : { error: UNREADABLE };
  } catch {
    return { error: UNREADABLE };
  } finally {
    URL.revokeObjectURL(url);
  }
}
