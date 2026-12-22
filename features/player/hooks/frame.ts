"use client";

import { useEffect, useRef, useState } from "react";
import { desktop, invoke } from "@/features/dev/bridge";

const key = "jubeline:frame";
const home = { x: 0, y: 0, w: 760, h: 438 };

export function useFrame() {
  const ref = useRef<HTMLDivElement>(null);
  const [mini, setMini] = useState(false);
  const [pos, setPos] = useState(home);

  useEffect(() => {
    if (desktop()) return;
    function fit() {
      let saved = home;
      try {
        const data = JSON.parse(localStorage.getItem(key) ?? "null");
        if (data && Object.keys(home).every((k) => Number.isFinite(data[k]))) saved = data;
      } catch {}
      const w = Math.max(710, Math.min(saved.w, innerWidth - 32));
      const h = Math.max(438, Math.min(saved.h, innerHeight - 80));
      setPos({ ...clamp(saved.x, saved.y, w, h), w, h });
    }
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [mini]);

  function clamp(x: number, y: number, w: number, h: number) {
    const dx = Math.max(0, (innerWidth - w - 32) / 2);
    const dy = Math.max(0, (innerHeight - h - 80) / 2);
    return { x: Math.max(-dx, Math.min(dx, x)), y: Math.max(-dy, Math.min(dy, y)) };
  }

  function save(next: typeof home) {
    setPos(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }

  /** Moves or resizes the player inside the web page. The desktop app moves its native window instead (grab in features/dev/window.ts). */
  function drag(ev: React.PointerEvent, resize = false) {
    if (ev.button !== 0 || (!resize && (ev.target as HTMLElement).closest("a,button,input"))) return;
    if (desktop() || mini || innerWidth < 750) return;
    const { clientX, clientY } = ev;
    function move(ev: PointerEvent) {
      if (resize) scale(pos.w + 2 * (ev.clientX - clientX), pos.h + 2 * (ev.clientY - clientY));
      else save({ ...pos, ...clamp(pos.x + ev.clientX - clientX, pos.y + ev.clientY - clientY, pos.w, pos.h) });
    }
    function stop() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function scale(width: number, height: number) {
    const w = Math.max(710, Math.min(width, innerWidth - 32));
    const h = Math.max(438, Math.min(height, innerHeight - 80));
    save({ w, h, ...clamp(pos.x, pos.y, w, h) });
  }
  function resizeKey(ev: React.KeyboardEvent) {
    if (!ev.key.startsWith("Arrow")) return;
    ev.preventDefault();
    scale(
      pos.w + (ev.key === "ArrowRight" ? 16 : ev.key === "ArrowLeft" ? -16 : 0),
      pos.h + (ev.key === "ArrowDown" ? 16 : ev.key === "ArrowUp" ? -16 : 0),
    );
  }

  function hide(cmd: "minimize" | "close") {
    if (desktop()) void invoke(cmd);
    else setMini(true);
  }
  const style = mini ? {} : { width: pos.w, height: pos.h, left: pos.x, top: pos.y };
  return { ref, mini, style, drag, resizeKey, hide, restore: () => setMini(false), reset: () => save(home) };
}
