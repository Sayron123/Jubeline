"use client";

import { useEffect, useRef } from "react";
import type { MascotState } from "@/lib/mascot";

type Sheet = {
  file: string;
  withoutHeadphones: string;
  frameWidth: number;
  frameHeight: number;
  neutral: { row: number; column: number };
  animations: Record<string, { row: number; durationsMs: number[] }>;
  look: { row: number; column: number; clockwiseDegreesFromUp: number }[];
};

const BASE = "/mascots/puff/";

// Which animation row of the kit plays for each app state.
const ROW: Record<MascotState, string> = {
  idle: "idle",
  listening: "jumping",
  speaking: "waving",
  thinking: "waiting",
  resting: "failed",
};

type Props = { state: MascotState; headphones: boolean; onError: () => void };

// Plays the Puff sprite kit. When idle, Puff looks toward the pointer while it moves nearby.
export default function SpriteSkin({ state, headphones, onError }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ state, headphones });
  latest.current = { state, headphones };
  const fail = useRef(onError);
  fail.current = onError;

  useEffect(() => {
    let dead = false;
    let raf = 0;
    const pointer = { x: 0, y: 0, at: -1e9 };
    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.at = performance.now();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(src));
        img.src = src;
      });

    (async () => {
      try {
        const sheet = (await (await fetch(BASE + "puff.json")).json()) as Sheet;
        const [withPhones, bare] = await Promise.all([load(BASE + sheet.file), load(BASE + sheet.withoutHeadphones)]);
        const el = canvas.current;
        if (dead || !el) return;
        const ctx = el.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        const { frameWidth: fw, frameHeight: fh } = sheet;
        const start = performance.now();
        let last = "";

        const frameAt = (now: number): { row: number; col: number } => {
          const { state: st } = latest.current;
          if (reduce) return { row: sheet.neutral.row, col: sheet.neutral.column };
          if (st === "idle" && now - pointer.at < 1500) {
            const r = el.getBoundingClientRect();
            const dx = pointer.x - (r.left + r.width / 2);
            const dy = pointer.y - (r.top + r.height / 2);
            if (Math.hypot(dx, dy) < 500) {
              const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
              let best = sheet.look[0];
              let gap = 360;
              for (const l of sheet.look) {
                const g = Math.abs(((deg - l.clockwiseDegreesFromUp + 540) % 360) - 180);
                if (g < gap) {
                  gap = g;
                  best = l;
                }
              }
              return { row: best.row, col: best.column };
            }
          }
          const anim = sheet.animations[ROW[st]];
          const total = anim.durationsMs.reduce((a, b) => a + b, 0);
          let t = (now - start) % total;
          let i = 0;
          while (t >= anim.durationsMs[i]) t -= anim.durationsMs[i++];
          return { row: anim.row, col: i };
        };

        const tick = (now: number) => {
          if (dead) return;
          const { row, col } = frameAt(now);
          const useBare = !latest.current.headphones;
          const key = `${row}:${col}:${useBare}`;
          if (key !== last) {
            last = key;
            ctx.clearRect(0, 0, el.width, el.height);
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(useBare ? bare : withPhones, col * fw, row * fh, fw, fh, 0, 0, el.width, el.height);
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        if (!dead) fail.current();
      }
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <canvas ref={canvas} width={384} height={416} className="sprite-canvas" role="img" aria-label={`Puff, ${state}`} />;
}
