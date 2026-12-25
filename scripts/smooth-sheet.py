#!/usr/bin/env python3
"""Make the sheets behind the mascot's "Smooth" style from the drawn sheets.

Usage: python scripts/smooth-sheet.py [character ...]     (no name: every folder with a sheet.webp)
Needs: pip install opencv-python-headless numpy pillow    (in a virtual environment outside the repo)

Reads public/mascots/puff/puff.json for the layout, and <character>/sheet.webp and sheet-bare.webp.
Writes next to them smooth.json, and smooth/<row>.webp and smooth/<row>-bare.webp for every animation. One file per
animation, because a browser decodes a whole file to show any part of it: 5 MB for one of these, 44 MB for all in one.

Each drawing becomes STEPS cells: the same drawing bent up to half way to the one before it and half way to the
one after it. A cell never mixes two drawings, because open and closed eyes on top of each other look like ghosts.
smooth.json holds the outline box of every drawing. features/mas/frames.ts uses it to line up two cells before it
fades from one to the other, so the app can show a new picture on every screen refresh.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

STEPS = 4
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "mascots")
with open(os.path.join(ROOT, "puff", "puff.json")) as f:
    meta = json.load(f)
FW, FH, COLS = meta["frameWidth"], meta["frameHeight"], meta["columns"]
COUNT = {a["row"]: len(a["durationsMs"]) for a in meta["animations"].values()}
ROWS = sorted(COUNT)
GX, GY = np.meshgrid(np.arange(FW, dtype=np.float32), np.arange(FH, dtype=np.float32))
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)


def prem(img):
    a = img[..., 3:4] / 255.0
    return np.concatenate([img[..., :3] * a, img[..., 3:4]], axis=2).astype(np.float32)


def unprem(img):
    a = np.clip(img[..., 3:4], 0, 255)
    rgb = np.where(a > 1, img[..., :3] / np.maximum(a, 1) * 255.0, 0)
    return np.clip(np.concatenate([rgb, a], axis=2), 0, 255).astype(np.uint8)


def flow(a, b):
    ga = cv2.cvtColor(np.clip(a[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    gb = cv2.cvtColor(np.clip(b[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    # alpha edges matter for a cut-out sprite, so mix them into the flow input
    ga = cv2.addWeighted(ga, 0.6, a[..., 3].astype(np.uint8), 0.4, 0)
    gb = cv2.addWeighted(gb, 0.6, b[..., 3].astype(np.uint8), 0.4, 0)
    return dis.calc(ga, gb, None)


def warp(img, f, t):
    return cv2.remap(img, GX - f[..., 0] * t, GY - f[..., 1] * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def edge(profile):
    """Where a row of alpha values first rises past half, to a fraction of a pixel."""
    i = int(np.argmax(profile > 128))
    if i == 0:
        return 0.0
    lo, hi = float(profile[i - 1]), float(profile[i])
    return i - 1 + (128 - lo) / (hi - lo)


def box(img, where):
    """[left, top, right, bottom] of the drawing inside its cell."""
    x, y = img[..., 3].max(axis=0), img[..., 3].max(axis=1)
    if x.max() <= 128:
        sys.exit(f"{where} is empty. Check the frame counts against puff.json.")
    return [round(v, 1) for v in (edge(x), edge(y), FW - 1 - edge(x[::-1]), FH - 1 - edge(y[::-1]))]


def build(src, dst):
    """Writes the smooth cells of one sheet, a file per row, and returns the boxes of its drawings, row by row.
    dst is the path of the files, with {row} for the number."""
    sheet = np.array(Image.open(src).convert("RGBA"))
    want = (meta["rows"] * FH, COLS * FW)
    if sheet.shape[:2] != want:
        sys.exit(f"{src} is {sheet.shape[1]} x {sheet.shape[0]}, but it must be {want[1]} x {want[0]}.")
    boxes = []
    for row in ROWS:
        n = COUNT[row]
        out = np.zeros((FH, n * STEPS * FW, 4), np.uint8)
        frames = [prem(sheet[row * FH:(row + 1) * FH, c * FW:(c + 1) * FW].astype(np.float32)) for c in range(n)]
        boxes.append([box(img, f"{src}: row {row}, column {c}") for c, img in enumerate(frames)])
        for i, img in enumerate(frames):
            back, ahead = flow(img, frames[i - 1]), flow(img, frames[(i + 1) % n])
            for s in range(STEPS):
                t = (s + 0.5) / STEPS - 0.5
                x = (i * STEPS + s) * FW
                out[:, x:x + FW] = unprem(warp(img, ahead if t > 0 else back, abs(t)))
        file = dst.format(row=row)
        Image.fromarray(out).save(file, "WEBP", quality=88, method=6, exact=True)
        print(file, out.shape[1], "x", out.shape[0], os.path.getsize(file) // 1024, "KB")
    return boxes


names = sys.argv[1:] or sorted(d for d in os.listdir(ROOT) if os.path.exists(os.path.join(ROOT, d, "sheet.webp")))
for name in names:
    d = os.path.join(ROOT, name)
    os.makedirs(os.path.join(d, "smooth"), exist_ok=True)
    data = {
        "steps": STEPS,
        "rows": ROWS,
        "boxes": build(os.path.join(d, "sheet.webp"), os.path.join(d, meta["smooth"]["file"])),
        "bareBoxes": build(os.path.join(d, "sheet-bare.webp"), os.path.join(d, meta["smooth"]["withoutHeadphones"])),
    }
    with open(os.path.join(d, "smooth.json"), "w", newline="\n") as f:
        json.dump(data, f, separators=(",", ":"))
