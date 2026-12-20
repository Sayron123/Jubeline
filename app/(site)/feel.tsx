"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Feel({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    kids.forEach((kid, i) => kid.style.setProperty("--n", String(i)));
    if (!("IntersectionObserver" in window)) {
      el.dataset.in = "1";
      return;
    }
    const watch = new IntersectionObserver(
      ([hit]) => {
        if (!hit.isIntersecting) return;
        el.dataset.in = "1";
        watch.disconnect();
      },
      { threshold: 0.15 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  return (
    <div
      ref={box}
      className={className}
      onPointerMove={(ev) => {
        const card = (ev.target as Element).closest<HTMLElement>("[data-glow]");
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", ev.clientX - r.left + "px");
        card.style.setProperty("--my", ev.clientY - r.top + "px");
      }}
    >
      {children}
    </div>
  );
}
