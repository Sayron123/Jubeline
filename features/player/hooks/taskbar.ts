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

/**
 * One second of silence, looped while a song plays. Chromium gives Windows the Media Session of the top-most
 * frame that plays sound; without this that is the YouTube frame, whose session has no Previous or Next and
 * ignores ours. Tested in WebView2: with it, Windows shows this page's session.
 */
let quiet: HTMLAudioElement | null = null;
function hush(on: boolean) {
  if (!quiet && !on) return;
  if (!quiet) {
    const rate = 8000;
    const wav = new DataView(new ArrayBuffer(44 + rate * 2));
    const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF");
    wav.setUint32(4, 36 + rate * 2, true);
    text(8, "WAVEfmt ");
    wav.setUint32(16, 16, true); // format block size
    wav.setUint16(20, 1, true); // plain PCM
    wav.setUint16(22, 1, true); // one channel
    wav.setUint32(24, rate, true);
    wav.setUint32(28, rate * 2, true); // bytes per second
    wav.setUint16(32, 2, true); // bytes per sample
    wav.setUint16(34, 16, true); // bits per sample
    text(36, "data");
    wav.setUint32(40, rate * 2, true); // the samples stay 0: silence
    quiet = new Audio(URL.createObjectURL(new Blob([wav.buffer], { type: "audio/wav" })));
    quiet.loop = true;
  }
  if (on) quiet.play().catch(() => {});
  else quiet.pause();
}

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
 * Runs when the player leaves the page by the app's own links (Sign in, for one): the song stops with it, so
 * Windows must stop showing it, and the silence must stop too, or the media keys would stay with Jubeline.
 */
const leave = () => () => {
  if (!windows()) return;
  sent = "";
  playingNow = false;
  hush(false);
  invoke("taskbar", { playing: false, play: false, prev: false, next: false, title: null }).catch(() => {});
  const media = navigator.mediaSession;
  if (media) {
    media.metadata = null;
    media.playbackState = "none";
  }
};

/**
 * Windows desktop app: shows the song and Previous, Start or Pause, and Next in the taskbar preview
 * (desktop/src-tauri/src/taskbar.rs) and in Windows' media controls (the Media Session, which WebView2 passes
 * on to Windows, see hush()). Presses come back as `jubeline-taskbar` events, which useShortcuts runs. Does
 * nothing on the website and on macOS.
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
      hush(playing);
      handle(media);
      const shown = media.metadata;
      if (!title) media.metadata = null;
      else if (shown?.title !== title || shown.artist !== channel || shown.artwork[0]?.src !== art)
        media.metadata = new MediaMetadata({ title, artist: channel, artwork: art ? [{ src: art }] : [] });
      media.playbackState = !title ? "none" : playing ? "playing" : "paused";
    }
    return () => {};
  }, [playing, play, prev, next, title, channel, art]);
  // Its own subscription with a fixed function: a cleanup inside tell would also run on every change of song or
  // state, and briefly stop the silence.
  useSyncExternalStore(leave, nothing, nothing);
  useSyncExternalStore(tell, nothing, nothing);
}
