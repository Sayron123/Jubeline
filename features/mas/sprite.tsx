"use client";

import { useReducedMotion } from "@/shared/hooks/motion";
import { useLite } from "@/shared/hooks/phone";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { at, blend, fit, lookAt, type Box } from "./frames";
import { pace } from "./pace";
import { ignore, pointer, same, track } from "./pointer";
import type { MascotState, SPRITE_MOVES } from "./prefs";
import { rowStore } from "./rows";

/** public/mascots/puff/puff.json. All sprite characters share this layout. */
type Sheet = {
  file: string;
  withoutHeadphones: string;
  columns: number;
  frameWidth: number;
  frameHeight: number;
  neutral: { row: number; column: number };
  animations: Record<string, { row: number; durationsMs: number[] }>;
  look: { row: number; column: number; clockwiseDegreesFromUp: number }[];
  /** One file per row. `{row}` stands for its number. */
  smooth: { file: string; withoutHeadphones: string };
};
/** smooth.json of one character, written by scripts/smooth-sheet.py. `rows` are the rows that have a smooth file, in the order of the boxes. */
type Smooth = { steps: number; rows: number[]; boxes: Box[][]; bareBoxes: Box[][] };

export const MOVES: readonly { id: (typeof SPRITE_MOVES)[number]; name: string; row: string; n: number; hop?: boolean }[] = [
  { id: "idle", name: "Idle", row: "idle", n: 0 },
  { id: "happy", name: "Happy", row: "jumping", n: 4 },
  { id: "wave", name: "Wave", row: "waving", n: 3 },
  { id: "jump", name: "Jump", row: "jumping", n: 4, hop: true },
  { id: "left", name: "Left", row: "running-left", n: 2 },
  { id: "right", name: "Right", row: "running-right", n: 1 },
  { id: "sad", name: "Sad", row: "failed", n: 5 },
  { id: "thinking", name: "Thinking", row: "review", n: 8 },
  { id: "waiting", name: "Waiting", row: "waiting", n: 6 },
  { id: "working", name: "Working", row: "running", n: 7 },
];

const ROW: Record<MascotState, string> = {
  idle: "idle",
  listening: "jumping",
  speaking: "waving",
  thinking: "waiting",
  resting: "failed",
};

type Props = {
  /** Folder in public/mascots. */
  dir: string;
  state: MascotState;
  headphones: boolean;
  look: "smooth" | "sprites";
  /** Look at the pointer while idle. */
  follow: boolean;
  move?: string;
  onError: () => void;
};

async function blob(src: string, signal?: AbortSignal) {
  return (await fetch(src, { signal })).blob();
}

async function json<T>(src: string) {
  return (await (await fetch(src)).json()) as T;
}

export default function SpriteSkin({ dir, state, headphones, look, follow, move, onError }: Props) {
  const reduce = useReducedMotion();
  const lite = useLite();
  const smoothly = look === "smooth";
  const latest = useRef({ state, move, onError });
  latest.current = { state, move, onError };
  useSyncExternalStore(follow && !reduce ? track : ignore, same, same);

  /** Loads the art and draws until the canvas goes away. `follow` is not used here, so switching it restarts nothing. */
  const play = useCallback(
    (el: HTMLCanvasElement) => {
      let dead = false;
      let stop = () => {};
      let free = () => {};
      const base = "/mascots/" + dir + "/";

      async function start() {
        const sheet = await json<Sheet>("/mascots/puff/puff.json");
        const file = await blob(base + (headphones ? sheet.file : sheet.withoutHeadphones));
        const ctx = el.getContext("2d");
        if (dead) return;
        if (!ctx) throw new Error("no canvas");
        const { frameWidth: fw, frameHeight: fh } = sheet;
        const scale = el.width / fw;
        ctx.imageSmoothingQuality = "high";

        if (reduce) {
          const { row, column } = sheet.neutral;
          const img = await createImageBitmap(file, column * fw, row * fh, fw, fh);
          if (!dead) ctx.drawImage(img, 0, 0, el.width, el.height);
          return img.close();
        }

        // createImageBitmap decodes off the main thread. A canvas decodes an <img> while drawing it, which holds up the
        // page for 150 ms or more.
        /** Rows of the drawn sheet, 1.3 MB each. */
        const drawn = rowStore((row) => createImageBitmap(file, 0, row * fh, sheet.columns * fw, fh), false);
        const files = new Map<number, Blob>();
        /** Rows of the smooth drawings, up to 5 MB each and 38 MB together, so phones hold two at most. */
        const cells = rowStore(async (row) => {
          const name = headphones ? sheet.smooth.file : sheet.smooth.withoutHeadphones;
          // On a phone the other rows wait for this one, so a stalled download has to end.
          if (!files.has(row)) files.set(row, await blob(base + name.replace("{row}", String(row)), AbortSignal.timeout(15000)));
          return createImageBitmap(files.get(row)!);
        }, lite);
        free = () => {
          drawn.close();
          cells.close();
        };

        let smooth: { steps: number; rows: number[]; boxes: Box[][] } | null = null;
        // The drawn sheet plays until this arrives, and stays when a character has no smooth drawings.
        if (smoothly)
          json<Smooth>(base + "smooth.json")
            .then(({ steps, rows, boxes, bareBoxes }) => {
              smooth = { steps, rows, boxes: headphones ? boxes : bareBoxes };
            })
            .catch(() => {});

        /** The smooth animation on screen. It plays on until the next one is decoded, so a change never stutters. */
        let up: { img: ImageBitmap; line: number; ms: number[] } | null = null;

        let last = "";
        /** Shows one drawing. Does nothing when it is already up. The picture before it stays while its row is on its way. */
        const still = (row: number, column: number) => {
          const key = row + ":" + column;
          if (key === last) return;
          const img = drawn.get(row);
          if (img === undefined && !last) latest.current.onError();
          if (!img) return;
          last = key;
          ctx.clearRect(0, 0, el.width, el.height);
          ctx.drawImage(img, column * fw, 0, fw, fh, 0, 0, el.width, el.height);
        };

        const look16 = () => {
          const r = el.getBoundingClientRect();
          return lookAt(sheet.look, pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
        };

        const tick = (now: number) => {
          const { state: mood, move: id } = latest.current;
          const picked = MOVES.find((m) => m.id === id);
          const { row, durationsMs: ms } = sheet.animations[picked ? picked.row : ROW[mood]];
          const { i, done } = at(ms, now);
          // One hop per loop, so Puff is highest in the drawing that is in the air.
          // The hop is 8% high and Puff is 8% smaller while it plays, so the top never leaves the box. Windows cuts the
          // window around that box.
          const hop = picked?.hop ? Math.sin(Math.PI * done) * 8 : 0;
          el.style.transform = picked?.hop ? `translateY(${(-hop).toFixed(2)}%) scale(0.92)` : "";
          el.style.transformOrigin = "50% 100%";

          const seen = !id && mood === "idle" && now - pointer.at < 1500 ? look16() : null;
          if (seen) return still(seen.row, seen.column);
          const line = smooth ? smooth.rows.indexOf(row) : -1;
          const img = line < 0 ? undefined : cells.get(row);
          if (img !== null) up = img ? { img, line, ms } : null;
          if (!smooth || !up) return still(row, i);

          const { steps } = smooth;
          const { img: strip, ms: times } = up;
          const boxes = smooth.boxes[up.line];
          const { a, b, mix, pos, aPos, bPos } = blend(times, now, steps);
          const put = (cell: number, from: number, share: number) => {
            if (share <= 0) return;
            const [x, y, w, h] = fit(boxes, from, pos, fw, fh);
            ctx.globalAlpha = share;
            ctx.drawImage(strip, cell * fw, 0, fw, fh, x * scale, y * scale, w * scale, h * scale);
          };
          last = "";
          ctx.clearRect(0, 0, el.width, el.height);
          put(a, aPos, 1 - mix);
          ctx.globalCompositeOperation = "lighter"; // adds the two shares up to a solid picture
          put(b, bPos, mix);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
        };
        stop = pace(el, tick, lite);
      }

      start().catch(() => {
        if (!dead) latest.current.onError();
      });
      return () => {
        dead = true;
        stop();
        free();
      };
    },
    [dir, reduce, headphones, smoothly, lite],
  );

  return (
    <canvas
      ref={play}
      width={lite ? 192 : 384}
      height={lite ? 208 : 416}
      // The class bobs the canvas on every frame, which phones leave out.
      className={"sprite-canvas " + (smoothly && !lite ? "smooth" : "sprites")}
      role="img"
      aria-label={`Puff, ${state}`}
    />
  );
}
