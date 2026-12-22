"use client";

import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Heart, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, type LucideIcon } from "lucide-react";
import Brand from "@/shared/ui/brand";
import { MascotArt } from "@/features/mas/mas";
import { useCfg } from "@/features/settings/provider";
import { invoke, useDesktop } from "@/features/dev/bridge";
import { useWindowState } from "@/features/dev/window";
import { popOut, shapeTo, TopEdge } from "@/features/dev/shape";
import { CHANNEL, parseMiniCmd, type MiniCmd, type MiniMsg, type MiniState } from "@/features/player/lib/mini-link";
import type { Cfg } from "@/features/settings/cfg";
import { fmtTime } from "@/shared/lib/format";
import type { RepeatMode, Track } from "@/shared/lib/types";

type DocPiP = {
  requestWindow: (o?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
};

const getApi = (): DocPiP | null =>
  typeof window !== "undefined" && "documentPictureInPicture" in window ? ((window as unknown as { documentPictureInPicture: DocPiP }).documentPictureInPicture) : null;

const still = () => () => {};

/** What the main player hands the desktop mini window. Read when the window asks, so it is always current. */
export type MiniHost = { state: () => MiniState; cfg: Cfg; cmd: (c: MiniCmd) => void };

/**
 * The mini player. On the website it is a Document Picture-in-Picture window that the player renders into
 * (MiniPlayer below). In the desktop app the webview offers that API but has no window to give it, so there it
 * is a second, always-on-top native window (desktop/src-tauri/src/mini.rs, spa/mini.tsx) that mirrors this one.
 *
 * @param host - read by the desktop mini window; the latest render's values are kept in a ref
 * @returns the PiP window to render into (website only), whether either kind is open, and how to open and close it
 */
export function useMiniWindow(host: MiniHost) {
  const desk = useDesktop();
  const pip = useSyncExternalStore(still, () => getApi() !== null, () => false);
  const [win, setWin] = useState<Window | null>(null);
  const [err, setError] = useState("");
  const latest = useRef(host);
  latest.current = host;
  const listen = useCallback(() => (desk ? serve(latest) : () => {}), [desk]);
  useSyncExternalStore(listen, alwaysNull, alwaysNull);
  const { mini } = useWindowState();

  const close = useCallback(() => {
    if (desk) {
      void invoke("close_mini").catch(() => {});
      return;
    }
    setWin((w) => {
      try {
        w?.close();
      } catch {}
      return null;
    });
  }, [desk]);

  const open = useCallback(async () => {
    setError("");
    if (desk) {
      await invoke("open_mini").catch(() => setError("Could not open the mini player."));
      return;
    }
    const api = getApi();
    if (!api) {
      setError("Your browser can't pop out the player. Use Chrome, Edge or Brave.");
      return;
    }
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
  }, [desk]);

  return { win, supported: desk || pip, isOpen: desk ? mini : win !== null, error: err, open, close };
}

const alwaysNull = () => null;

/**
 * Answers the desktop mini window over the channel while the player is on screen. Commands are checked
 * before they run; the state goes back a moment later, once React has applied the command. A subscription
 * with no value of its own: it only needs to live as long as the player.
 */
function serve(host: RefObject<MiniHost>) {
  const channel = new BroadcastChannel(CHANNEL);
  const reply = () => {
    const msg: MiniMsg = { t: "state", state: host.current.state(), cfg: host.current.cfg };
    channel.postMessage(msg);
  };
  let later = 0;
  channel.onmessage = (ev: MessageEvent<unknown>) => {
    const msg = ev.data as Partial<MiniMsg> | null;
    if (msg?.t === "ask") reply();
    else if (msg?.t === "cmd") {
      const cmd = parseMiniCmd(msg.cmd);
      if (!cmd) return;
      host.current.cmd(cmd);
      clearTimeout(later);
      later = window.setTimeout(reply, 60);
    }
  };
  return () => {
    clearTimeout(later);
    channel.close();
  };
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

export type DeckProps = {
  track?: Track | null;
  playing: boolean;
  time: number;
  duration: number;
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

/**
 * The mini player's markup, shared by the website's pop-out and the desktop mini window.
 *
 * @param solo - the desktop window: `bar` holds its buttons, and Puff sits in the top bar unless the window pops
 *   it out over its top edge (Windows)
 * @param onGrab - mousedown on the top bar, to move the desktop window
 */
export function MiniDeck({
  track,
  playing,
  time,
  duration,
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
  solo = false,
  bar,
  onGrab,
}: DeckProps & { solo?: boolean; bar?: ReactNode; onGrab?: (ev: React.MouseEvent) => void }) {
  const {
    cfg: { puff, mas },
  } = useCfg();
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const buddy = puff && mas.visible && (
    <div className="pop-buddy" aria-hidden="true">
      <MascotArt state={playing ? "listening" : "idle"} />
    </div>
  );
  // The desktop mini window on Windows is see-through and shaped like the player window (features/dev/shape.tsx).
  const cut = solo && popOut();
  return (
    <div
      ref={cut ? shapeTo : undefined}
      className={"pop widget glass" + (solo ? " solo" : "") + (cut ? " cut" : "") + (cut && buddy ? " lift" : "")}
    >
      {cut && <TopEdge />}
      {!solo && buddy}
      <header className="pop-bar" onMouseDown={onGrab}>
        <Brand />
        {solo && buddy}
        {bar}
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
          {track && <Btn name={liked ? "Unlike" : "Like"} icon={Heart} aria-pressed={liked} onClick={onLike} />}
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
    </div>
  );
}

/** The website's pop-out: the deck rendered into the Picture-in-Picture window. */
export default function MiniPlayer({ win, ...props }: DeckProps & { win: Window | null }) {
  if (!win) return null;
  return createPortal(<MiniDeck {...props} />, win.document.body);
}
