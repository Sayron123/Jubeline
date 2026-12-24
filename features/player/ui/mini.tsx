"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { ThumbsUp, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, type LucideIcon } from "lucide-react";
import { fmtTime } from "@/shared/lib/format";
import type { RepeatMode, Track } from "@/shared/lib/types";
import Credit from "@/shared/ui/credit";
import type { Clock } from "../lib/clock";
import { useClock } from "./seek";

type DocPiP = {
  requestWindow: (o?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
};

const getApi = (): DocPiP | null =>
  typeof window !== "undefined" && "documentPictureInPicture" in window ? ((window as unknown as { documentPictureInPicture: DocPiP }).documentPictureInPicture) : null;

const still = () => () => {};

/** The size it opens with: a picture of about 16:9 and every control. styles/mini.css has the layouts for others. */
const SIZE = { width: 330, height: 408 };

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
      const w = await api.requestWindow(SIZE);
      copyStyles(document, w.document);
      const stop = followLook(document.documentElement, w.document.documentElement);
      w.document.documentElement.lang = "en";
      w.document.body.className = "mini";
      w.document.title = "Jubeline";
      // The browser closes it by itself when this page goes away.
      w.addEventListener("pagehide", () => {
        stop();
        setWin(null);
      });
      setWin(w);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the mini player.");
    }
  }, []);

  return { win, supported, isOpen: win !== null, error: err, open, close };
}

/** Copies the theme and colors, which the settings put on <html>, now and whenever they change. Returns a stop function. */
function followLook(from: HTMLElement, to: HTMLElement) {
  const copy = () => {
    to.dataset.theme = from.dataset.theme ?? "dark";
    to.setAttribute("style", from.getAttribute("style") ?? "");
  };
  copy();
  const eye = new MutationObserver(copy);
  eye.observe(from, { attributes: true, attributeFilter: ["data-theme", "style"] });
  return () => eye.disconnect();
}

function copyStyles(from: Document, to: Document) {
  for (const sheet of Array.from(from.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
      // Addresses such as the font's are relative to the style file, which the new window doesn't have.
      const base = sheet.href ?? from.baseURI;
      const el = to.createElement("style");
      el.textContent = css.replace(/url\("([^"]+)"\)/g, (all, to: string) => (to.startsWith("#") ? all : `url("${new URL(to, base)}")`));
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
  const { time, duration } = useClock(clock);
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  return (
    <main className="pop" aria-label="Mini player">
      {track?.thumb ? (
        <div className="pop-art">
          <img src={track.thumb} alt="" />
        </div>
      ) : (
        <div className="pop-art sleeve">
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
        <div className="pop-line">
          <div style={{ width: `${pct}%` }} />
        </div>
        <span>{fmtTime(duration)}</span>
      </div>
      <div className="transport">
        <Btn name="Shuffle" icon={Shuffle} className="extra" aria-pressed={shuffle} onClick={onShuffle} />
        <Btn name="Previous" icon={SkipBack} onClick={onPrev} />
        <Btn name={playing ? "Pause" : "Start"} icon={playing ? Pause : Play} className="main-play" onClick={onToggle} />
        <Btn name="Next" icon={SkipForward} onClick={onNext} />
        <Btn name={"Repeat " + repeat} icon={repeat === "one" ? Repeat1 : Repeat} className="extra" aria-pressed={repeat !== "off"} onClick={onRepeat} />
      </div>
      <div className="level">
        <Volume2 aria-hidden size={18} />
        <input type="range" min={0} max={100} value={volume} aria-label="Volume" onChange={(ev) => onVolume(Number(ev.target.value))} />
        <span>{volume}%</span>
      </div>
      <Credit />
    </main>
  );
}
