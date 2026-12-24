"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ThumbsUp, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, type LucideIcon } from "lucide-react";
import Brand from "@/shared/ui/brand";
import { MascotArt } from "@/features/mas/mas";
import { useCfg } from "@/features/settings/provider";
import { fmtTime } from "@/shared/lib/format";
import type { RepeatMode, Track } from "@/shared/lib/types";
import type { Clock } from "../lib/clock";
import { useClock } from "./seek";

type DocPiP = {
  requestWindow: (o?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
};

const getApi = (): DocPiP | null =>
  typeof window !== "undefined" && "documentPictureInPicture" in window ? ((window as unknown as { documentPictureInPicture: DocPiP }).documentPictureInPicture) : null;

const still = () => () => {};

/**
 * The website's mini player: a Document Picture-in-Picture window that the player renders into (MiniPlayer
 * below). The desktop app shrinks its own window instead (shrink in desktop/src-tauri/src/shrink.rs).
 */
export function useMiniWindow() {
  const supported = useSyncExternalStore(still, () => getApi() !== null, () => false);
  const [win, setWin] = useState<Window | null>(null);
  const [err, setError] = useState("");

  const close = useCallback(() => {
    setWin((w) => {
      try {
        w?.close();
      } catch {}
      return null;
    });
  }, []);

  const open = useCallback(async () => {
    const api = getApi();
    if (!api) {
      setError("Your browser can't pop out the player. Use Chrome, Edge or Brave.");
      return;
    }
    setError("");
    try {
      const w = await api.requestWindow({ width: 330, height: 440 });
      copyStyles(document, w.document);
      const root = document.documentElement;
      w.document.documentElement.dataset.theme = root.dataset.theme ?? "dark";
      w.document.documentElement.setAttribute("style", root.getAttribute("style") ?? "");
      w.document.documentElement.lang = "en";
      w.document.body.className = "mini";
      w.document.title = "Jubeline";
      // The browser closes it by itself when this page goes away.
      w.addEventListener("pagehide", () => setWin(null));
      setWin(w);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the mini player.");
    }
  }, []);

  return { win, supported, isOpen: win !== null, error: err, open, close };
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
  clock: Clock;
  liked: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLike: () => void;
  onShuffle: () => void;
  onRepeat: () => void;
  onVolume: (v: number) => void;
};

function Btn({ name, icon: Icon, className = "", ...rest }: React.ComponentProps<"button"> & { name: string; icon: LucideIcon }) {
  return (
    <button type="button" title={name} aria-label={name} className={"tool " + className} {...rest}>
      <Icon aria-hidden size={18} strokeWidth={1.9} />
    </button>
  );
}

export default function MiniPlayer({
  win,
  track,
  playing,
  clock,
  liked,
  shuffle,
  repeat,
  volume,
  onToggle,
  onPrev,
  onNext,
  onLike,
  onShuffle,
  onRepeat,
  onVolume,
}: Props) {
  const {
    cfg: { puff, mas },
  } = useCfg();
  const { time, duration } = useClock(clock);
  if (!win) return null;
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  return createPortal(
    <div className="pop widget glass">
      {puff && mas.visible && (
        <div className="pop-buddy" aria-hidden="true">
          <MascotArt state={playing ? "listening" : "idle"} />
        </div>
      )}
      <header className="pop-bar">
        <Brand />
      </header>
      <section className="deck" aria-label="Now playing">
        {track?.thumb ? (
          <div className="screen pop-art">
            <img src={track.thumb} alt="" />
          </div>
        ) : (
          <div className="sleeve">
            <img src="/mascots/chill.webp" alt="" />
          </div>
        )}
        <div className="now-title">
          <div className="meta">
            <strong className="title" title={track?.title}>
              {track?.title ?? "Nothing playing"}
            </strong>
            <span className="chan">{track?.channel ?? "Search for a song or ask Puff"}</span>
          </div>
          {track && <Btn name={liked ? "Unlike" : "Like"} icon={ThumbsUp} className="like" aria-pressed={liked} onClick={onLike} />}
        </div>
        <div className="seek" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress">
          <span>{fmtTime(time)}</span>
          <div className="pop-bar-track">
            <div style={{ width: `${pct}%` }} />
          </div>
          <span>{fmtTime(duration)}</span>
        </div>
        <div className="transport">
          <Btn name="Shuffle" icon={Shuffle} aria-pressed={shuffle} onClick={onShuffle} />
          <Btn name="Previous" icon={SkipBack} onClick={onPrev} />
          <Btn name={playing ? "Pause" : "Start"} icon={playing ? Pause : Play} className="main-play" onClick={onToggle} />
          <Btn name="Next" icon={SkipForward} onClick={onNext} />
          <Btn name={"Repeat " + repeat} icon={repeat === "one" ? Repeat1 : Repeat} aria-pressed={repeat !== "off"} onClick={onRepeat} />
        </div>
        <div className="level">
          <Volume2 aria-hidden size={18} />
          <input type="range" min={0} max={100} value={volume} aria-label="Volume" onChange={(ev) => onVolume(Number(ev.target.value))} />
          <span>{volume}%</span>
        </div>
      </section>
    </div>,
    win.document.body,
  );
}
