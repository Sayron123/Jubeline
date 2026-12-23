import { SITE, inApp } from "@/shared/lib/site";
import type { VideoAt, YTOptions, YTPlayer } from "./iframe";
import { embedQuery } from "./look";

/*
 * YouTube only plays embeds that identify themselves with an HTTP Referer (error 153 otherwise), and
 * WebKit sends none from the tauri:// and capacitor:// pages of the macOS and iOS apps. There, the
 * player runs inside /embed.html on the hosted site, and this class drives it with messages.
 */

/** Whether this page can't host a YouTube embed itself. */
export const needsFrame = () => inApp && !/^https?:$/.test(window.location.protocol);

const LOAD_MS = 15_000;

type Status = { state: number; time: number; duration: number; volume: number };
const FIELDS = ["state", "time", "duration", "volume"] as const;

/** The status numbers in a message from embed.html. Anything that is not a finite number is dropped. */
function statusOf(data: Record<string, unknown>): Partial<Status> {
  const out: Partial<Status> = {};
  for (const k of FIELDS) {
    const v = data[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

/** The embed.html that reads `?controls=` and `?cc=` and takes cueVideoById says so in its "ready" message. */
const LOOKS_VERSION = 2;

export class FramedPlayer implements YTPlayer {
  private readonly frame = document.createElement("iframe");
  private readonly events: NonNullable<YTOptions["events"]>;
  private readonly timer: ReturnType<typeof setTimeout>;
  private now: Status = { state: -1, time: 0, duration: 0, volume: 100 };
  /** Whether the hosted page could apply the look. An older page ignores it and shows YouTube's controls. */
  looks = false;

  /** Replaces `el`, as YT.Player does. */
  constructor(el: HTMLElement, opts: YTOptions) {
    this.events = opts.events ?? {};
    // An older hosted page ignores the query, so a new app still plays there, with YouTube's controls.
    const vars = opts.playerVars ?? {};
    this.frame.src =
      SITE + "/embed.html" + embedQuery({ controls: vars.controls !== 0, captions: vars.cc_load_policy === 1 });
    this.frame.width = String(opts.width ?? "100%");
    this.frame.height = String(opts.height ?? "100%");
    this.frame.title = "YouTube player";
    this.frame.style.border = "0";
    this.frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    window.addEventListener("message", this.hear);
    // Any code that does not mean "skip this video" shows the check-your-connection notice.
    this.timer = setTimeout(() => this.events.onError?.({ data: 0 }), LOAD_MS);
    el.replaceWith(this.frame);
  }

  private hear = (ev: MessageEvent<unknown>) => {
    if (ev.source !== this.frame.contentWindow || ev.origin !== SITE) return;
    if (typeof ev.data !== "object" || ev.data === null) return;
    const msg = ev.data as Record<string, unknown>;
    const { type } = msg;
    const data = typeof msg.data === "number" ? msg.data : 0;
    this.now = { ...this.now, ...statusOf(msg) };
    if (type === "ready") {
      clearTimeout(this.timer);
      this.looks = msg.v === LOOKS_VERSION;
      this.events.onReady?.();
    } else if (type === "state") this.events.onStateChange?.({ data });
    else if (type === "error") this.events.onError?.({ data });
  };

  private send(name: string, ...args: unknown[]) {
    this.frame.contentWindow?.postMessage({ name, args }, SITE);
  }

  loadVideoById(id: string | VideoAt) {
    this.now = { ...this.now, time: typeof id === "string" ? 0 : (id.startSeconds ?? 0), duration: 0 };
    this.send("loadVideoById", id);
  }
  /** Only called when `looks` is true, so the page knows this call. */
  cueVideoById(id: string | VideoAt) {
    this.now = { ...this.now, time: typeof id === "string" ? 0 : (id.startSeconds ?? 0), duration: 0 };
    this.send("cueVideoById", id);
  }
  playVideo() {
    this.send("playVideo");
  }
  pauseVideo() {
    this.send("pauseVideo");
  }
  seekTo(seconds: number, allowSeekAhead: boolean) {
    this.now = { ...this.now, time: seconds };
    this.send("seekTo", seconds, allowSeekAhead);
  }
  setVolume(v: number) {
    this.now = { ...this.now, volume: v };
    this.send("setVolume", v);
  }
  getVolume() {
    return this.now.volume;
  }
  getCurrentTime() {
    return this.now.time;
  }
  getDuration() {
    return this.now.duration;
  }
  getPlayerState() {
    return this.now.state;
  }
  destroy() {
    clearTimeout(this.timer);
    window.removeEventListener("message", this.hear);
    this.frame.remove();
  }
}
