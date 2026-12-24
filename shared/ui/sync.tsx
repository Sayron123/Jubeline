"use client";

import { useCallback, useState } from "react";
import { CloudOff, HardDrive } from "lucide-react";
import { follow, HOLD_MS, holds, land, type Look, type Shown } from "@/shared/lib/sync-look";
import "./sync.css";

type Props = { as: "small" | "p"; look: Look; text: string; className?: string };

/** The sync status: a ring while it syncs, a check that draws itself when it finishes, then stillness. */
export default function SyncStatus({ as: Tag, look, text, className }: Props) {
  const [kept, setShown] = useState<Shown>({ look, text, fresh: false });
  const shown = follow(kept, look, text);
  if (shown !== kept) setShown(shown);
  const waiting = holds(shown, look);
  // A ref callback is the timer: React runs its cleanup when sync starts again before the wait is over.
  const hold = useCallback(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setShown(land(text)), HOLD_MS);
    return () => clearTimeout(timer);
  }, [waiting, text]);

  return (
    <Tag
      ref={hold}
      className={className ? `sync ${className}` : "sync"}
      role="status"
      data-look={shown.look}
      data-fresh={shown.fresh || undefined}
      // The glow ends last. After it, hiding and showing the screen cannot replay the check.
      onAnimationEnd={(ev) => {
        if (ev.animationName === "sync-glow") setShown((prev) => ({ ...prev, fresh: false }));
      }}
    >
      {shown.look !== "none" && (
        <span className="sync-mark" aria-hidden>
          {shown.look === "device" ? (
            <HardDrive />
          ) : shown.look === "trouble" ? (
            <CloudOff />
          ) : (
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" pathLength="100" />
              {shown.look === "done" && <path d="m8 12.2 2.8 2.8 5.4-5.6" pathLength="100" />}
            </svg>
          )}
        </span>
      )}
      <span className="sync-word" key={shown.look}>
        {shown.text}
      </span>
    </Tag>
  );
}
