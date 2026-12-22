# Mascot skins

Puff (the sprite kit in `puff/`) is the default. A simple SVG Puff is the fallback. A character is either a set of sprite sheets (Puff, Moon, Sun) or a Rive file.

## Add a Rive character

1. Make it in Rive and export a `.riv` file.
2. Put the file in this folder.
3. Add it to `manifest.json`:

   ```json
   { "skins": [{ "id": "fox", "name": "Fox", "file": "fox.riv" }] }
   ```

Users can also pick any `.riv` from their computer in Settings > Customize. It is saved in the browser only.

The Rive file must contain:

- A **state machine** (any name; the first one is used).
- A **number input named `state`**: `0` idle, `1` listening, `2` speaking, `3` thinking, `4` resting. Older files that only know 0 to 2 still work.

If the file has no state machine, its first animation plays on a loop and the mascot still works.
If it fails to load, the app falls back to Puff.
A file with pointer listeners reacts to the pointer over its own picture. Follow cursor turns that off, clicks on the picture included.

## Add a sprite character

1. Draw two sheets as described below and put them in a new folder: `<folder>/sheet.webp` and `<folder>/sheet-bare.webp`.
2. Make the in-between frames for Smooth. The script stops with a message if a sheet has the wrong size or a drawing is missing.

   ```
   python scripts/smooth-sheet.py <folder>
   ```

3. Add the character to `SPRITES` in `features/mas/prefs.ts`, and to the list of characters in `features/settings/mascot.tsx` if it is not there yet.

Never draw `sheet-smooth.webp`, `sheet-smooth-bare.webp` or `smooth.json` by hand. Without them the character still works, and Smooth looks the same as Sprites.

### The two sheets

| | |
| --- | --- |
| `sheet.webp` | The character wearing headphones |
| `sheet-bare.webp` | The same drawings in the same poses, without headphones |
| Format | WebP (lossless or quality 88 and up), RGBA, sRGB. A PNG master is fine to hand over |
| Size | exactly **1536 x 2288** px: 8 columns x 11 rows |
| One frame | exactly **192 x 208** px, no gaps or lines between frames |
| Background | fully transparent, no glow, floor or shadow. Unused frames are fully transparent |
| Drawing area | x 5 to 186 and y 7 to 195 inside the frame. Nothing may touch the frame's edge |
| Position | same scale and same middle in every frame. Only a jump leaves the ground |

Both sheets are needed. The Headphones switch swaps one for the other while the animation plays on.

### The rows

Fill each row from the left. `puff/puff.json` holds these counts and times, and every sprite character shares them.

| Row | Name in `puff.json` | Drawings | Time per drawing, ms | What it shows | When it plays |
| --- | --- | --- | --- | --- | --- |
| 0 | `idle` | 6 | 900, 380, 110, 110, 460, 880 | Breathing. Eyes closed in the 3rd | Music paused |
| 0 | `neutral` | 1, in the 7th column | - | Standing still, eyes open | Reduced motion, always |
| 1 | `running-right` | 8 | 105 each | Leaning and bouncing to the viewer's right | "Right" preview |
| 2 | `running-left` | 8 | 105 each | The same to the viewer's left | "Left" preview |
| 3 | `waving` | 4 | 200, 190, 190, 230 | One hand waves | Assistant speaks |
| 4 | `jumping` | 5 | 155, 165, 200, 165, 235 | Crouch, rise, top, fall, land | Music plays |
| 5 | `failed` | 8 | 160, 160, 150, 250, 290, 220, 220, 260 | Sad, then tears | Resting |
| 6 | `waiting` | 6 | 310, 270, 300, 330, 310, 300 | Hands together, waiting | Assistant thinks |
| 7 | `running` | 6 | 200, 180, 170, 200, 180, 170 | Busy, determined face | "Working" preview |
| 8 | `review` | 6 | 300, 310, 300, 310, 320, 310 | Hand on chin | "Thinking" preview |
| 9 | look | 8 | - | Head and eyes turned to 0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5 degrees | Follow cursor, while idle |
| 10 | look | 8 | - | The same for 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5 degrees | Follow cursor, while idle |

- 74 drawings per sheet, so 148 per character.
- Look directions run clockwise as the viewer sees them: 0 is up, 90 is the viewer's right, 180 is down, 270 is the viewer's left.
- Rows 0 to 8 loop, so the last drawing must lead back into the first.
- Smooth bends each drawing half way to its neighbors. It works best when a hand or the body moves less than about 35 px between two drawings, and when nothing appears or disappears except eyes, mouth and tears.

## What Pengu still needs

Today Pengu is four still pictures, which CSS moves (idle breathe and sway, hop and tilt; see `.pengu` in `app/globals.css`): `chill.webp`, `sunshine.webp`, `pillow.webp` and `sleep.webp`. They can guide the look, but they are not frames: their sizes and poses differ.

| Folder | Version | Files to draw |
| --- | --- | --- |
| `pengu/` | Pengu as in the four pictures | `sheet.webp`, `sheet-bare.webp` |
| `pengu-girl/` | Girl | `sheet.webp`, `sheet-bare.webp` |
| `pengu-boy/` | Boy | `sheet.webp`, `sheet-bare.webp` |
| `pengu-black/` | Black | `sheet.webp`, `sheet-bare.webp` |

That is 8 sheets with 592 drawings. Each version works by itself, so `pengu/` can ship first. Use the same poses in all four, so that switching between them does not make Pengu jump.

When `pengu/` is ready, run the script and add `pengu: "pengu"` to `SPRITES`. The still pictures are then no longer used for it. Each other version needs its own `SPRITES` line and a name in Settings, for example `"pengu-girl": "pengu-girl"`.
