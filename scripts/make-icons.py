#!/usr/bin/env python3
"""Make the app icons that are only the J, on a see-through background.

Usage: python scripts/make-icons.py
Needs: pip install numpy pillow scipy

The J is cut out of the 1024 px picture inside icon.icns, which keeps its dark square: macOS wants a full one, as
do apple-touch-icon.png, icon-maskable-512.png and the phone apps' icons. This script leaves all of those alone.
"""
import io
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "desktop/src-tauri/icons"
MARGIN = 0.04  # of the icon's side, above and below the J
BACK = np.array([21, 18, 38], float)  # #151226


def source() -> Image.Image:
    data = (ICONS / "icon.icns").read_bytes()
    at = 8
    while at < len(data):
        kind, size = data[at : at + 4], struct.unpack(">I", data[at + 4 : at + 8])[0]
        if kind == b"ic10":
            # An upscale of the 512 px drawing, so it goes back to that size.
            return Image.open(io.BytesIO(data[at + 8 : at + size])).convert("RGB").resize((512, 512), Image.LANCZOS)
        at += size
    raise SystemExit("icon.icns has no 1024 px picture")


def cut_out(picture: Image.Image) -> Image.Image:
    """Takes the flat background away. An edge pixel is mix*J + (1-mix)*BACK, which is solved for mix."""
    pixels = np.array(picture, float)
    far = np.sqrt(((pixels - BACK) ** 2).sum(2))
    # Filling holes keeps the eyes and mouth, which are about as dark as the background.
    shape = ndimage.binary_fill_holes(far > 12)
    inside = ndimage.binary_erosion(shape, iterations=3)
    near = ndimage.binary_dilation(shape, iterations=2)
    # For every pixel, the colour of the closest pixel that is surely J.
    _, (y, x) = ndimage.distance_transform_edt(~inside, return_indices=True)
    colour = pixels[y, x]
    step = colour - BACK
    mix = ((pixels - BACK) * step).sum(2) / np.maximum((step**2).sum(2), 1)
    alpha = np.where(inside, 1.0, np.where(near, np.clip(mix, 0, 1), 0.0))
    alpha[alpha < 0.02] = 0
    rgb = np.where(inside[..., None], pixels, colour)
    out = Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8), "RGBA")
    return out.crop(out.getchannel("A").getbbox())


def icon(j: Image.Image, side: int) -> Image.Image:
    """The J as tall as the icon allows, scaled with premultiplied alpha so no edge gets a fringe."""
    high = max(1, round(side * (1 - 2 * MARGIN)))
    wide = round(j.width * high / j.height)
    small = j.convert("RGBa").resize((wide, high), Image.LANCZOS, reducing_gap=3.0).convert("RGBA")
    if side <= 32:  # a little sharper, so the face stays
        sharp = small.filter(ImageFilter.UnsharpMask(radius=0.6, percent=90))
        sharp.putalpha(small.getchannel("A"))
        small = sharp
    out = Image.new("RGBA", (side, side))
    out.paste(small, ((side - wide) // 2, (side - high) // 2))
    return out


def tiny(j: Image.Image, side: int = 16) -> Image.Image:
    """16 px: the heart and face turn to mush, so both are drawn again with whole pixels, in the same places."""
    bare = np.array(j)
    rgb = bare[..., :3].astype(float)
    solid = bare[..., 3] > 250
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    ink = ndimage.binary_fill_holes(solid) & (r + g + b < 180)
    cheek = solid & (r > 200) & (g > 110) & (b < 210) & (np.arange(j.height)[:, None] > j.height * 0.55)
    spots, found = ndimage.label(ink)
    middles = [ndimage.center_of_mass(ink, spots, n) for n in range(1, found + 1) if (spots == n).sum() > 50]
    face = ndimage.binary_dilation(ink | cheek, iterations=3)
    _, (y, x) = ndimage.distance_transform_edt(face, return_indices=True)
    bare[face] = bare[y[face], x[face]]
    # The heart is the piece that starts highest.
    pieces, _ = ndimage.label(bare[..., 3] > 0)
    rows, columns = np.nonzero(pieces == pieces[np.nonzero(pieces)][0])
    heart = tuple(int(v) for v in np.median(bare[rows, columns, :3], axis=0)) + (255,)
    bare[ndimage.binary_dilation(pieces == pieces[rows[0], columns[0]], iterations=3), 3] = 0
    # The canvas keeps the heart's room: icon() scales by the whole drawing's height.
    out = icon(Image.fromarray(bare, "RGBA"), side)

    scale = round(side * (1 - 2 * MARGIN)) / j.height
    left, top = (side - round(j.width * scale)) // 2, (side - round(side * (1 - 2 * MARGIN))) // 2
    at = sorted((left + int(cx * scale), top + int(cy * scale)) for cy, cx in middles)
    eyes, mouth = (at[0], at[-1]), at[len(at) // 2]
    middle = left + int((columns.min() + columns.max()) / 2 * scale)
    for y0, row in enumerate((".X.X.", "XXXXX", ".XXX.", "..X..")):
        for x0, mark in enumerate(row):
            if mark == "X":
                out.putpixel((min(side - 5, middle - 2) + x0, y0), heart)
    dark = (20, 14, 40, 255)
    for x0, y0 in eyes:
        out.putpixel((x0, y0), dark)
    for dx in (-1, 0):
        out.putpixel((mouth[0] + dx + 1, mouth[1]), dark)
    return out


def save_ico(path: Path, sizes: dict[int, Image.Image]) -> None:
    # Tauri uses the first picture for the window icon, so 32 px leads.
    order = [32, 16, 24, 48, 64, 256]
    blobs = []
    for side in order:
        buffer = io.BytesIO()
        sizes[side].save(buffer, "PNG", optimize=True)
        blobs.append(buffer.getvalue())
    head, at = struct.pack("<HHH", 0, 1, len(order)), 6 + 16 * len(order)
    for side, blob in zip(order, blobs):
        head += struct.pack("<BBBBHHII", side % 256, side % 256, 0, 0, 1, 32, len(blob), at)
        at += len(blob)
    path.write_bytes(head + b"".join(blobs))


def main() -> None:
    j = cut_out(source())
    sizes = {side: icon(j, side) for side in (24, 32, 48, 64, 128, 192, 256, 512)}
    sizes[16] = tiny(j)
    for side, path in {
        32: ICONS / "32x32.png",
        128: ICONS / "128x128.png",
        256: ICONS / "128x128@2x.png",
        512: ICONS / "icon.png",
        192: ROOT / "public/icons/icon-192.png",
    }.items():
        sizes[side].save(path, optimize=True)
    sizes[512].save(ROOT / "public/icons/icon-512.png", optimize=True)
    save_ico(ICONS / "icon.ico", sizes)


if __name__ == "__main__":
    main()
