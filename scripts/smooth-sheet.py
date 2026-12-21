#!/usr/bin/env python3
"""Make in-between frames for the Puff sprite sheets so "Smooth" plays at ~40 fps.

Usage: python3 scripts/smooth-sheet.py
Needs: pip install opencv-python-headless numpy pillow
Reads public/mascots/**/sheet*.webp + puff/puff.json, writes sheet-smooth*.webp next to them.
Each animation row is stretched to cols*STEPS: column i*STEPS+s is frame i moved s/STEPS of the way to frame i+1.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

STEPS = 4
ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "mascots")
meta = json.load(open(os.path.join(ROOT, "puff", "puff.json")))
FW, FH = meta["frameWidth"], meta["frameHeight"]
ROWS = sorted({a["row"] for a in meta["animations"].values()})
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)


def prem(img):
    a = img[..., 3:4] / 255.0
    return np.concatenate([img[..., :3] * a, img[..., 3:4]], axis=2).astype(np.float32)


def flow(a, b):
    ga = cv2.cvtColor(np.clip(a[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    gb = cv2.cvtColor(np.clip(b[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    # alpha edges matter for a cut-out sprite, so mix them into the flow input
    ga = cv2.addWeighted(ga, 0.6, a[..., 3].astype(np.uint8), 0.4, 0)
    gb = cv2.addWeighted(gb, 0.6, b[..., 3].astype(np.uint8), 0.4, 0)
    return dis.calc(ga, gb, None)


def warp(img, f, t):
    h, w = img.shape[:2]
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(img, gx - f[..., 0] * t, gy - f[..., 1] * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def between(a, b, fab, fba, t):
    wa = warp(a, fab, t)
    wb = warp(b, fba, 1 - t)
    return wa * (1 - t) + wb * t


def unprem(img):
    a = np.clip(img[..., 3:4], 0, 255)
    rgb = np.where(a > 1, img[..., :3] / np.maximum(a, 1) * 255.0, 0)
    return np.clip(np.concatenate([rgb, a], axis=2), 0, 255).astype(np.uint8)


def build(src, dst):
    sheet = np.array(Image.open(src).convert("RGBA"))
    cols = meta["columns"]
    out = np.zeros((len(ROWS) * FH, cols * STEPS * FW, 4), np.uint8)
    for ri, row in enumerate(ROWS):
        n = next(len(a["durationsMs"]) for a in meta["animations"].values() if a["row"] == row)
        frames = [prem(sheet[row * FH:(row + 1) * FH, c * FW:(c + 1) * FW].astype(np.float32)) for c in range(n)]
        for i in range(n):
            a, b = frames[i], frames[(i + 1) % n]
            fab, fba = flow(a, b), flow(b, a)
            for s in range(STEPS):
                cell = a if s == 0 else between(a, b, fab, fba, s / STEPS)
                x = (i * STEPS + s) * FW
                out[ri * FH:(ri + 1) * FH, x:x + FW] = unprem(cell) if s else sheet[row * FH:(row + 1) * FH, i * FW:(i + 1) * FW]
    Image.fromarray(out, "RGBA").save(dst, "WEBP", quality=88, method=6, exact=True)
    print(dst, out.shape[1], "x", out.shape[0], os.path.getsize(dst) // 1024, "KB")


for skin in ["puff", "moon", "sun"]:
    d = os.path.join(ROOT, skin)
    for name in ["sheet", "sheet-bare"]:
        build(os.path.join(d, name + ".webp"), os.path.join(d, name.replace("sheet", "sheet-smooth") + ".webp"))
