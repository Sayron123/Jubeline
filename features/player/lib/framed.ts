import { SITE, inApp } from "@/shared/lib/site";
import type { YTOptions, YTPlayer } from "./iframe";

/*
 * YouTube only plays embeds that identify themselves with an HTTP Referer (error 153 otherwise), and
 * WebKit sends none from the tauri:// and capacitor:// pages of the macOS and iOS apps. There, the
 * player runs inside /embed.html on the hosted site, and this class drives it with messages.
 */

/** Whether this page can't host a YouTube embed itself. */
export const needsFrame = () => inApp && !/^https?:$/.test(window.location.protocol);

const LOAD_MS = 15_000;

type Status = { state: number; time: number; duration: number; volume: number };
type Event = { type: "ready" | "state" | "error" | "tick"; data?: number } & Partial<Status>;

export class FramedPlayer implements YTPlayer {
  private readonly frame = document.createElement("iframe");
  private readonly events: NonNullable<YTOptions["events"]>;
  private readonly timer: ReturnType<typeof setTimeout>;
  private now: Status = { state: -1, time: 0, duration: 0, volume: 100 };

  /** Replaces `el`, as YT.Player does. */
  constructor(el: HTMLElement, opts: YTOptions) {
    this.events = opts.events ?? {};
    this.frame.src = SITE + "/embed.html";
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

  private hear = (ev: MessageEvent<Event>) => {
    if (ev.source !== this.frame.contentWindow || ev.origin !== SITE) return;
    const { type, data = 0, ...status } = ev.data;
    this.now = { ...this.now, ...status };
    if (type === "ready") {
      clearTimeout(this.timer);
      this.events.onReady?.();
    } else if (type === "state") this.events.onStateChange?.({ data });
    else if (type === "error") this.events.onError?.({ data });
  };

  private send(name: string, ...args: unknown[]) {
    this.frame.contentWindow?.postMessage({ name, args }, SITE);
  }

  loadVideoById(id: string) {
    this.now = { ...this.now, time: 0, duration: 0 };
    this.send("loadVideoById", id);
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
