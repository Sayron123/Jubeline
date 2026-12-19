"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fmtTime } from "@/lib/format";
import type { Track } from "@/lib/types";

// Pop-out mini player using Document Picture-in-Picture (Chromium: Chrome, Edge, Brave).
// It shows the song and the main buttons in a small always-on-top window. The video
// itself stays in the main tab, so keep that tab open.

type DocPiP = {
  requestWindow: (o?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
};

const getApi = (): DocPiP | null =>
  typeof window !== "undefined" && "documentPictureInPicture" in window ? ((window as unknown as { documentPictureInPicture: DocPiP }).documentPictureInPicture) : null;

export function useMiniWindow() {
  const [win, setWin] = useState<Window | null>(null);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setSupported(getApi() !== null), []);

  const close = useCallback(() => {
    setWin((w) => {
      try {
        w?.close();
      } catch {}
      return null;
    });
  }, []);

  // Must be called from a click: the browser requires a user gesture.
  const open = useCallback(async () => {
    const api = getApi();
    if (!api) {
      setError("Your browser can't pop out the player. Use Chrome, Edge or Brave.");
      return;
    }
    setError("");
    try {
      const w = await api.requestWindow({ width: 340, height: 190 });
      copyStyles(document, w.document);
      w.document.documentElement.lang = "en";
      w.document.body.className = "mini";
      w.document.title = "Jubeline";
      w.addEventListener("pagehide", () => setWin(null));
      setWin(w);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the mini player.");
    }
  }, []);

  useEffect(() => {
    // Close the pop-out together with the page.
    const onUnload = () => win?.close();
    window.addEventListener("pagehide", onUnload);
    return () => window.removeEventListener("pagehide", onUnload);
  }, [win]);

  return { win, supported, error, open, close };
}

function copyStyles(from: Document, to: Document) {
  for (const sheet of Array.from(from.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
      const el = to.createElement("style");
      el.textContent = css;
      to.head.appendChild(el);
    } catch {
      if (sheet.href) {
        const link = to.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        to.head.appendChild(link);
      }
    }
  }
}

type Props = {
  win: Window | null;
  track?: Track;
  playing: boolean;
  time: number;
  duration: number;
  liked: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLike: () => void;
};

export default function MiniPlayer({ win, track, playing, time, duration, liked, onToggle, onPrev, onNext, onLike }: Props) {
  if (!win) return null;
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  return createPortal(
    <div className="mini-box">
      <div className="mini-top">
        {track?.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={track.thumb} alt="" width={96} height={72} />
        ) : (
          <div className="mini-noart" />
        )}
        <div className="mini-meta">
          <strong>{track?.title ?? "Nothing playing"}</strong>
          <span>{track?.channel ?? "Pick a song in the main tab"}</span>
        </div>
      </div>
      <div className="mini-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="mini-time">
        <span>{fmtTime(time)}</span>
        <span>{fmtTime(duration)}</span>
      </div>
      <div className="mini-ctl">
        <button type="button" className="ico" onClick={onPrev} aria-label="Previous">⏮</button>
        <button type="button" className="play mini-play" onClick={onToggle} aria-label={playing ? "Pause" : "Play"}>{playing ? "⏸" : "▶"}</button>
        <button type="button" className="ico" onClick={onNext} aria-label="Next">⏭</button>
        <button type="button" className={liked ? "ico on" : "ico"} onClick={onLike} aria-pressed={liked} aria-label="Like">♥</button>
      </div>
    </div>,
    win.document.body,
  );
}
