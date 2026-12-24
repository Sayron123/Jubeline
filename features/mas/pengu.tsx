"use client";

import { useReducedMotion } from "@/shared/hooks/motion";
import { useLite } from "@/shared/hooks/phone";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { lookAt } from "./frames";
import { PENGU_COLUMNS, PENGU_LOOK, PENGU_MOVES, moveOf, penguAnim, type MascotState } from "./prefs";
import { pace } from "./pace";
import { ignore, pointer, same, track } from "./pointer";

/** Side of one frame, in pixels. Every sheet in public/mascots/pengu has square frames. */
const SIDE = 192;
const BASE = "/mascots/pengu/";
/** Frame n of look.webp looks n * 22.5 degrees clockwise from up. */
const LOOK = Array.from({ length: PENGU_LOOK }, (_, n) => ({
  row: Math.floor(n / PENGU_COLUMNS),
  column: n % PENGU_COLUMNS,
  clockwiseDegreesFromUp: n * 22.5,
}));

type Props = {
  state: MascotState;
  /** The saved choice. See PENGU_MOVES. */
  move: string;
  /** Look at the pointer while idle with the default chosen. */
  follow: boolean;
  onError: () => void;
};

/**
 * Pengu, played from sprite sheets on a canvas. Only the sheet that is needed is loaded. The one on screen plays on
 * until the next has arrived, so he never blinks out, and at most those two are held in memory.
 */
export default function PenguSkin({ state, move, follow, onError }: Props) {
  const reduce = useReducedMotion();
  const lite = useLite();
  const latest = useRef({ state, move, onError });
  latest.current = { state, move, onError };
  useSyncExternalStore(follow && !reduce ? track : ignore, same, same);

  /** Plays until the canvas goes away. `follow` is not used here, so switching it restarts nothing. */
  const play = useCallback(
    (el: HTMLCanvasElement) => {
      let dead = false;
      const ctx = el.getContext("2d");
      if (!ctx) {
        queueMicrotask(() => latest.current.onError());
        return;
      }
      ctx.imageSmoothingQuality = "high";
      /** Decoded sheets: the one on screen, and at most one that has just arrived. */
      const held = new Map<string, ImageBitmap>();
      let loading = "";
      /** Sheets that would not load, so they are not asked for again every frame. */
      const failed = new Set<string>();
      let shown = "";
      let look: ImageBitmap | null = null;

      const decode = async (file: string) => {
        const res = await fetch(BASE + file);
        if (!res.ok) throw new Error(file);
        return createImageBitmap(await res.blob());
      };

      /** Fetches one sheet, one at a time. A sheet nobody wants any more is closed as it arrives. */
      const load = (name: string) => {
        loading = name;
        decode(name + ".webp")
          .then((img) => {
            loading = "";
            if (dead || name !== wanted()) return img.close();
            held.set(name, img);
          })
          .catch(() => {
            loading = "";
            failed.add(name);
            if (!dead && !shown) latest.current.onError();
          });
      };

      const wanted = () => penguAnim(latest.current.state, latest.current.move);
      /** The looking frames are small, so they load the first time the pointer is seen moving. */
      let lookLoading = false;
      const loadLook = () => {
        lookLoading = true;
        decode("look.webp")
          .then((img) => {
            if (dead) img.close();
            else look = img;
          })
          .catch(() => {});
      };

      let last = "";
      const tick = (now: number) => {
        const { state: mood, move: id } = latest.current;
        const want = penguAnim(mood, id);
        if (want !== shown) {
          if (held.has(want)) {
            shown = want;
            for (const [name, img] of held) {
              if (name === want) continue;
              img.close();
              held.delete(name);
            }
          } else if (!loading && !failed.has(want)) load(want);
        }
        const sheet = held.get(shown);
        if (!sheet) return;
        const info = PENGU_MOVES.find((m) => m.id === shown)!;
        // Looks at the pointer for 1.5 s after it moves, only while idle with the default chosen.
        let img = sheet;
        let frame = reduce ? 0 : Math.floor(((now % info.ms) / info.ms) * info.frames);
        const seeing = !reduce && mood === "idle" && !moveOf("pengu", id) && now - pointer.at < 1500;
        if (seeing && !look && !lookLoading) loadLook();
        if (seeing && look) {
          const r = el.getBoundingClientRect();
          const seen = lookAt(LOOK, pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
          if (seen) {
            img = look;
            frame = seen.row * PENGU_COLUMNS + seen.column;
          }
        }
        const key = (img === look ? "look" : shown) + ":" + frame;
        if (key === last) return;
        last = key;
        ctx.clearRect(0, 0, SIDE, SIDE);
        ctx.drawImage(img, (frame % PENGU_COLUMNS) * SIDE, Math.floor(frame / PENGU_COLUMNS) * SIDE, SIDE, SIDE, 0, 0, SIDE, SIDE);
      };
      const stop = pace(el, tick, lite);
      return () => {
        dead = true;
        stop();
        for (const img of held.values()) img.close();
        look?.close();
      };
    },
    [reduce, lite],
  );

  return <canvas ref={play} width={SIDE} height={SIDE} className="sprite-canvas" role="img" aria-label={`Pengu, ${state}`} />;
}
