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

The script writes `smooth.json` and a `smooth/` folder with one file per animation, named after its row: `smooth/4.webp` and, without headphones, `smooth/4-bare.webp`. A browser decodes a whole file to show any part of it, so separate files keep phones light. Never draw them by hand. Without them the character still works, and Smooth looks the same as Sprites.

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

## Pengu

Pengu is not a Puff-style sheet. His sheets were recorded from the owner's own Mascot Animation page, one file per animation, so the app needs no second renderer. They are in `pengu/` and described by `pengu/pengu.json`:

- Frames are square, 192 x 192, and go left to right in 10 columns, then down. Every frame lasts `ms / frames` (about 24 a second) and each loop is seamless, so nothing is blended.
- `idle`, `chill`, `pillow`, `sunshine`, `sleep`, `guitar`, `walk` and `jump` (`<name>.webp`). With the default choice he does `idle`, `guitar` while music plays, `sunshine` while Puff speaks, `pillow` while it thinks and `sleep` while it rests. A chosen animation plays while idle or while music plays.
- `look.webp`: 16 frames of `idle` looking around. Frame n looks n x 22.5 degrees clockwise from up. Used by Follow cursor, while idle with the default chosen.
- `picker.webp`: the small pictures for the Settings buttons, one row of 96 x 96 squares in the order of `PENGU_MOVES`, so Settings does not load the sheets. Add a square when adding an animation.
- Only the sheet that is needed is loaded, and at most two are held in memory (the one playing and the one arriving).
- The code reads the same numbers from `PENGU_MOVES` in `features/mas/prefs.ts`. A test compares them with `pengu.json` and the file sizes, so change both together.
- `chill.webp` in this folder's parent stays for the player's start screen and Settings.

Girl, boy and black versions would each need their own folder with the same files. They are not made yet.
