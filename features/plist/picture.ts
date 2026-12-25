import type { Plist } from "@/shared/lib/types";

/** Pictures are squares of this many pixels at most. */
export const PICTURE_PX = 256;
/** The longest picture in characters, about 30 KB. The database refuses longer ones. */
export const PICTURE_MAX = 41_000;
/** What all pictures on this device may take, so that they never crowd out the library in local storage. */
export const PICTURES_MAX = 1_500_000;
/** Larger files and images could freeze a phone while they open. */
export const FILE_MAX = 30 * 1024 * 1024;
export const PIXELS_MAX = 64_000_000;

const SHAPE = /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

/** The only form that is stored, sent or shown. */
export const isPicture = (x: unknown): x is string => typeof x === "string" && x.length <= PICTURE_MAX && SHAPE.test(x);

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/**
 * Whether a file starts like a photo: JPEG, PNG, GIF, WebP, AVIF or HEIC. SVG is a document and never passes,
 * whatever the file is called. Needs the first 12 bytes.
 */
export function isPhoto(head: Uint8Array): boolean {
  if (head.length < 12) return false;
  const brand = text(head, 8, 12);
  return (
    (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
    text(head, 0, 8) === "\x89PNG\r\n\x1a\n" ||
    text(head, 0, 4) === "GIF8" ||
    (text(head, 0, 4) === "RIFF" && brand === "WEBP") ||
    (text(head, 4, 8) === "ftyp" && /^(avif|avis|hei[cx]|mif1)$/.test(brand))
  );
}

/** The middle square of an image, and the size to draw it at. Small images are not blown up. */
export function square(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side, px: Math.min(PICTURE_PX, Math.round(side)) };
}

/**
 * The best-looking version that fits, or null.
 *
 * @param draw - canvas.toDataURL. A browser that can't write a format answers with a PNG, which isPicture refuses.
 */
export function encode(draw: (type: string, quality: number) => string): string | null {
  for (const type of ["image/webp", "image/jpeg"]) {
    for (const quality of [0.85, 0.7, 0.5, 0.3]) {
      const url = draw(type, quality);
      if (isPicture(url)) return url;
    }
  }
  return null;
}

/** A changed or removed picture. The stamp always goes up, as in editList, but the playlist's own stamp stays. */
export const restamp = (pl: Plist, picture: string | undefined, now = Date.now()) => ({
  picture,
  pictureAt: Math.max(now, (pl.pictureAt ?? 0) + 1),
});

/** Gives a playlist a picture, or removes it. */
export const setPicture = (all: Plist[], id: string, picture?: string, now = Date.now()): Plist[] =>
  all.map((pl) => (pl.id === id && !pl.deleted ? { ...pl, ...restamp(pl, picture, now) } : pl));

/** Whether this device can keep one more picture for this playlist: within PICTURES_MAX, and with storage to spare. */
export function hasRoom(all: Plist[], id: string, picture: string): boolean {
  if (all.reduce((sum, pl) => sum + (pl.id === id ? 0 : (pl.picture?.length ?? 0)), picture.length) > PICTURES_MAX) return false;
  try {
    localStorage.setItem("jubeline:room", picture);
    localStorage.removeItem("jubeline:room");
  } catch (err) {
    return !(err instanceof DOMException && err.name === "QuotaExceededError");
  }
  return true;
}

/** A picture as another device left it. Without `picture` it was removed there. */
export type Got = { id: string; at: number; picture?: string };

/** Takes over pictures that changed later than the ones here. The list comes back unchanged when none did. */
export function putPictures(all: Plist[], got: Got[]): Plist[] {
  const newer = new Map(got.map((g) => [g.id, g]));
  let changed = false;
  const next = all.map((pl) => {
    const g = newer.get(pl.id);
    if (!g || pl.deleted || g.at <= (pl.pictureAt ?? 0)) return pl;
    changed = true;
    return { ...pl, picture: g.picture, pictureAt: g.at };
  });
  return changed ? next : all;
}

/** The pictures as saved on this device, apart from the library. The newest go in first, up to PICTURES_MAX. */
export function packPictures(all: Plist[]): string {
  let room = PICTURES_MAX;
  const out: Record<string, { at: number; src?: string }> = {};
  for (const pl of all.filter((p) => p.pictureAt).sort((a, b) => b.pictureAt! - a.pictureAt!)) {
    const size = pl.picture?.length ?? 0;
    // Left out with its stamp, so that the next sync brings it back.
    if (size > room) continue;
    room -= size;
    out[pl.id] = { at: pl.pictureAt!, src: pl.picture };
  }
  return JSON.stringify(out);
}

/** Puts saved pictures back on their playlists. Anything malformed is skipped. */
export function unpackPictures(all: Plist[], raw: string | null): Plist[] {
  let saved: Record<string, { at?: unknown; src?: unknown } | null> = {};
  try {
    saved = JSON.parse(raw ?? "{}") ?? {};
  } catch {}
  return all.map((pl) => {
    const { at, src } = (Object.hasOwn(saved, pl.id) && saved[pl.id]) || {};
    if (typeof at !== "number" || !(at > 0) || (src !== undefined && !isPicture(src))) return pl;
    return { ...pl, picture: src, pictureAt: at };
  });
}
