import { useCallback, useSyncExternalStore } from "react";
import { desktop, invoke } from "@/features/dev/bridge";
import type { Track } from "@/shared/lib/types";

/** What the taskbar and Windows' media controls show: the song, Pause or Start, and which buttons work. */
export type Now = { track?: Track; playing: boolean; play: boolean; prev: boolean; next: boolean };

type Press = "play" | "prev" | "next";

const nothing = () => null;
const windows = () => desktop() && navigator.userAgent.includes("Windows");
const press = (detail: Press) => window.dispatchEvent(new CustomEvent("jubeline-taskbar", { detail }));

/** What Rust was last told, so a render that changes nothing sends nothing. */
let sent = "";
let playingNow = false;
let handled = false;

/** Windows' media controls (Quick Settings, the volume pop-up, the lock screen) press the same buttons. */
function handle(media: MediaSession) {
  if (handled) return;
  handled = true;
  const on = (action: MediaSessionAction, run: () => void) => {
    try {
      media.setActionHandler(action, run);
    } catch {}
  };
  on("play", () => !playingNow && press("play"));
  on("pause", () => playingNow && press("play"));
  on("previoustrack", () => press("prev"));
  on("nexttrack", () => press("next"));
}

/**
 * Windows desktop app: shows the song and Previous, Start or Pause, and Next in the taskbar preview
 * (desktop/src-tauri/src/taskbar.rs) and in Windows' media controls (the Media Session, which WebView2 passes
 * on to Windows). Presses come back as `jubeline-taskbar` events, which useShortcuts runs. Does nothing on
 * the website and on macOS.
 */
export function useTaskbar({ track, playing, play, prev, next }: Now) {
  const title = track?.title ?? "";
  const channel = track?.channel ?? "";
  const art = track?.thumb ?? "";
  const tell = useCallback(() => {
    if (!windows()) return () => {};
    playingNow = playing;
    const now = JSON.stringify([playing, play, prev, next, title]);
    if (now !== sent) {
      sent = now;
      invoke("taskbar", { playing, play, prev, next, title: title || null }).catch(() => (sent = ""));
    }
    const media = navigator.mediaSession;
    if (media) {
      handle(media);
      const shown = media.metadata;
      if (!title) media.metadata = null;
      else if (shown?.title !== title || shown.artist !== channel || shown.artwork[0]?.src !== art)
        media.metadata = new MediaMetadata({ title, artist: channel, artwork: art ? [{ src: art }] : [] });
      media.playbackState = !title ? "none" : playing ? "playing" : "paused";
    }
    return () => {};
  }, [playing, play, prev, next, title, channel, art]);
  useSyncExternalStore(tell, nothing, nothing);
}
