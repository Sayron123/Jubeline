"use client";

import { useReducedMotion } from "@/shared/hooks/motion";
import { useEffect, useRef } from "react";
import type { MascotState } from "./prefs";

type Sheet = {
  file: string;
  withoutHeadphones: string;
  frameWidth: number;
  frameHeight: number;
  neutral: { row: number; column: number };
  animations: Record<string, { row: number; durationsMs: number[] }>;
  look: { row: number; column: number; clockwiseDegreesFromUp: number }[];
  smooth?: { file: string; withoutHeadphones: string; steps: number; rows: number[] };
};

const BLEND_MS = 100;

const BASE = "/mascots/puff/";

export const MOVES = [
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
] as const;

const ROW: Record<MascotState, string> = {
  idle: "idle",
  listening: "jumping",
  speaking: "waving",
  thinking: "waiting",
  resting: "failed",
};

type Props = {
  skin: string;
  state: MascotState;
  headphones: boolean;
  look?: "smooth" | "sprites";
  move?: string;
  onError: () => void;
};

export default function SpriteSkin({ skin, state, headphones, look = "smooth", move, onError }: Props) {
  const reduce = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ state, headphones, look, move });
  latest.current = { state, headphones, look, move };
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
        const base = skin === "kit" ? BASE : "/mascots/" + skin + "/";
        const [withPhones, bare] = await Promise.all([load(base + sheet.file), load(base + sheet.withoutHeadphones)]);
        const sm = sheet.smooth;
        let fine: [HTMLImageElement, HTMLImageElement] | null = null;
        if (sm && latest.current.look === "smooth" && !reduce) {
          try {
            fine = await Promise.all([load(base + sm.file), load(base + sm.withoutHeadphones)]);
          } catch {
            fine = null;
          }
        }
        const el = canvas.current;
        if (dead || !el) return;
        const ctx = el.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        const { frameWidth: fw, frameHeight: fh } = sheet;
        const start = performance.now();
        let last = "";

        const frameAt = (now: number): { row: number; col: number; fine?: { row: number; col: number }; hop: boolean } => {
          const { state: st, move: mv } = latest.current;
          const neutral = { row: sheet.neutral.row, col: sheet.neutral.column, hop: false };
          if (reduce) return neutral;
          if (!mv && st === "idle" && now - pointer.at < 1500) {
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
              return { row: best.row, col: best.column, hop: false };
            }
          }
          const picked = MOVES.find((m) => m.id === mv);
          const anim = sheet.animations[picked ? picked.row : ROW[st]];
          const total = anim.durationsMs.reduce((a, b) => a + b, 0);
          let t = (now - start) % total;
          let i = 0;
          while (t >= anim.durationsMs[i]) t -= anim.durationsMs[i++];
          const d = anim.durationsMs[i];
          const picks = { row: anim.row, col: i, hop: !!picked && "hop" in picked };
          const at = sm ? sm.rows.indexOf(anim.row) : -1;
          if (!fine || !sm || at < 0) return picks;
          const blend = Math.min(d, BLEND_MS);
          const into = t - (d - blend);
          const step = into <= 0 ? 0 : Math.min(sm.steps - 1, Math.floor((into / blend) * sm.steps));
          return { ...picks, fine: { row: at, col: i * sm.steps + step } };
        };

        const tick = (now: number) => {
          if (dead) return;
          const f = frameAt(now);
          const useBare = !latest.current.headphones;
          const key = `${f.fine ? "s" : "n"}:${f.fine?.row ?? f.row}:${f.fine?.col ?? f.col}:${useBare}`;
          if (key !== last) {
            last = key;
            ctx.clearRect(0, 0, el.width, el.height);
            ctx.imageSmoothingQuality = "high";
            if (f.fine && fine) {
              ctx.drawImage(fine[useBare ? 1 : 0], f.fine.col * fw, f.fine.row * fh, fw, fh, 0, 0, el.width, el.height);
            } else {
              ctx.drawImage(useBare ? bare : withPhones, f.col * fw, f.row * fh, fw, fh, 0, 0, el.width, el.height);
            }
          }
          el.style.transform = f.hop ? `translateY(${(-Math.abs(Math.sin(now / 260)) * 14).toFixed(1)}%)` : "";
          if (!reduce) raf = requestAnimationFrame(tick);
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
  }, [skin, reduce, headphones, look]);

  return (
    <canvas ref={canvas} width={384} height={416} className={"sprite-canvas " + look} role="img" aria-label={`Puff, ${state}`} />
  );
}
