"use client";

import { useReducedMotion } from "@/shared/hooks/motion";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { at, blend, fit, lookAt, type Box } from "./frames";
import type { MascotState, SPRITE_MOVES } from "./prefs";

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
  smooth: { file: string; withoutHeadphones: string };
};
/** smooth.json of one character, written by scripts/smooth-sheet.py. `rows` maps rows of the smooth sheet to rows of the drawn one. */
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

/** Last place of the pointer, shared by every mascot on the page. */
const pointer = { x: 0, y: 0, at: -Infinity };
function track() {
  const moved = (ev: PointerEvent) => {
    pointer.x = ev.clientX;
    pointer.y = ev.clientY;
    pointer.at = performance.now();
  };
  window.addEventListener("pointermove", moved, { passive: true });
  return () => {
    window.removeEventListener("pointermove", moved);
    pointer.at = -Infinity; // ends a look that is still going on
  };
}
const ignore = () => () => {};
/** The pointer is read while drawing, so a move must not render the component. */
const same = () => 0;

async function blob(src: string) {
  return (await fetch(src)).blob();
}

async function json<T>(src: string) {
  return (await (await fetch(src)).json()) as T;
}

export default function SpriteSkin({ dir, state, headphones, look, follow, move, onError }: Props) {
  const reduce = useReducedMotion();
  const latest = useRef({ state, move, onError });
  latest.current = { state, move, onError };
  useSyncExternalStore(follow && !reduce ? track : ignore, same, same);

  /** Loads the art and draws until the canvas goes away. `follow` is not used here, so switching it restarts nothing. */
  const play = useCallback(
    (el: HTMLCanvasElement) => {
      let dead = false;
      let raf = 0;
      const base = "/mascots/" + dir + "/";
      const held: ImageBitmap[] = [];
      /**
       * Decodes one row of a sheet, or all of it, off the main thread and keeps it until the canvas goes away.
       * A canvas decodes an <img> while drawing it, which holds up the page for 150 ms or more.
       */
      const decode = async (file: Blob, ...part: [] | [number, number, number, number]) => {
        const img = await (part.length ? createImageBitmap(file, ...part) : createImageBitmap(file));
        if (dead) img.close();
        else held.push(img);
        return img;
      };

      async function start() {
        const sheet = await json<Sheet>("/mascots/puff/puff.json");
        const drawn = await decode(await blob(base + (headphones ? sheet.file : sheet.withoutHeadphones)));
        const ctx = el.getContext("2d");
        if (dead) return;
        if (!ctx) throw new Error("no canvas");
        const { frameWidth: fw, frameHeight: fh } = sheet;
        const scale = el.width / fw;
        ctx.imageSmoothingQuality = "high";

        let smooth: { file: Blob; steps: number; rows: number[]; boxes: Box[][] } | null = null;
        if (look === "smooth" && !reduce) {
          const file = headphones ? sheet.smooth.file : sheet.smooth.withoutHeadphones;
          // The drawn sheet plays until this arrives, and stays when a character has no smooth sheet.
          Promise.all([blob(base + file), json<Smooth>(base + "smooth.json")])
            .then(([file, { steps, rows, boxes, bareBoxes }]) => {
              smooth = { file, steps, rows, boxes: headphones ? boxes : bareBoxes };
            })
            .catch(() => {});
        }

        /** Rows of the smooth sheet that have been needed so far. One row takes 5 MB, the whole sheet 44 MB. */
        const strips = new Map<number, ImageBitmap | null | undefined>();
        /** A row of the smooth sheet: null while it is on its way, undefined when there is none. */
        const strip = (line: number) => {
          if (!smooth || line < 0) return undefined;
          if (!strips.has(line)) {
            strips.set(line, null);
            decode(smooth.file, 0, line * fh, sheet.columns * smooth.steps * fw, fh)
              .then((img) => strips.set(line, img))
              .catch(() => strips.set(line, undefined));
          }
          return strips.get(line);
        };
        /** The smooth animation on screen. It plays on until the next one is decoded, so a change never stutters. */
        let up: { img: ImageBitmap; line: number; ms: number[] } | null = null;

        let last = "";
        /** Shows one drawing. Does nothing when it is already up. */
        const still = (row: number, column: number) => {
          const key = row + ":" + column;
          if (key === last) return;
          last = key;
          ctx.clearRect(0, 0, el.width, el.height);
          ctx.drawImage(drawn, column * fw, row * fh, fw, fh, 0, 0, el.width, el.height);
        };

        const look16 = () => {
          const r = el.getBoundingClientRect();
          return lookAt(sheet.look, pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
        };

        const tick = (now: number) => {
          if (dead) return;
          if (reduce) return still(sheet.neutral.row, sheet.neutral.column);
          raf = requestAnimationFrame(tick);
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
          const img = strip(line);
          if (img !== null) up = img ? { img, line, ms } : null;
          if (!smooth || !up) return still(row, i);

          const { steps } = smooth;
          const { img: cells, ms: times } = up;
          const boxes = smooth.boxes[up.line];
          const { a, b, mix, pos, aPos, bPos } = blend(times, now, steps);
          const put = (cell: number, from: number, share: number) => {
            if (share <= 0) return;
            const [x, y, w, h] = fit(boxes, from, pos, fw, fh);
            ctx.globalAlpha = share;
            ctx.drawImage(cells, cell * fw, 0, fw, fh, x * scale, y * scale, w * scale, h * scale);
          };
          last = "";
          ctx.clearRect(0, 0, el.width, el.height);
          put(a, aPos, 1 - mix);
          ctx.globalCompositeOperation = "lighter"; // adds the two shares up to a solid picture
          put(b, bPos, mix);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
        };
        raf = requestAnimationFrame(tick);
      }

      start().catch(() => {
        if (!dead) latest.current.onError();
      });
      return () => {
        dead = true;
        cancelAnimationFrame(raf);
        for (const img of held) img.close();
      };
    },
    [dir, reduce, headphones, look],
  );

  return (
    <canvas ref={play} width={384} height={416} className={"sprite-canvas " + look} role="img" aria-label={`Puff, ${state}`} />
  );
}
