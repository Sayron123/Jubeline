import type { Library } from "./mine.ts";
import { parseTrack } from "../remote/protocol.ts";
import { readDraft, toolbox, type Search, type SearchResult } from "./tools.ts";
import type { Draft, PuffAction } from "./types.ts";

/**
 * Google's Live API WebSocket for short-lived tokens (v1beta only). The docs name both BidiGenerateContent and
 * BidiGenerateContentConstrained for tokens; the reference says Constrained. If a real key shows otherwise, change it here.
 */
export const LIVE_WS =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";

/** Uncached searches one voice chat may spend. The search route's daily caps apply on top. */
export const SESSION_SEARCHES = 6;
/** How long music stays quieter after the user stops talking, so it does not pump between words. */
export const DUCK_HOLD_MS = 800;

/** Share of the volume the music keeps while Puff or the user talks. */
export const DUCK_LEVEL = 0.3;

/**
 * The volume to give the player. Ducking only changes what the player plays: the saved volume and the slider keep `vol`.
 *
 * @param vol - the volume the user chose, 0 to 100
 * @param on - true while ducked
 */
export function duckedVolume(vol: number, on: boolean): number {
  return on ? Math.round(vol * DUCK_LEVEL) : vol;
}

export type LiveState = "connecting" | "listening" | "talking" | "ended";

export const STATE_TEXT: Record<LiveState, string> = {
  connecting: "Connecting to Puff…",
  listening: "Listening",
  talking: "Puff is talking",
  ended: "Voice chat ended",
};

/** The parts of a WebSocket the session uses, so tests can pass a fake Gemini. */
export type Sock = {
  readonly readyState: number;
  binaryType?: string;
  send(data: string): void;
  close(code?: number): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
};

export type TokenReply = { token: string; model: string; maxSeconds: number } | { error: string; message: string };

export type LiveDeps = {
  /** Opens the speaker. Called first, inside the press, so the browser lets it play. */
  speaker: (onIdle: () => void) => { play(b64: string): void; clear(): void; close(): void; readonly busy: boolean };
  /** Opens the microphone; throws when refused. */
  mic: (onChunk: (b64: string, rms: number) => void) => Promise<{ stop(): void }>;
  token: () => Promise<TokenReply>;
  /** Frees the server's one-at-a-time lock. */
  release: () => void;
  open: (url: string) => Sock;
  search: Search;
  /** The person's own songs. Read on the device, and only the list Puff asks for goes to Gemini. */
  mine?: () => Library | undefined;
  /** Runs player actions, the same function typed chat uses. Returns a note when something did not happen. */
  onActions: (actions: PuffAction[]) => string | void;
  onDraft: (draft: Draft) => void;
  onText: (from: "you" | "puff", text: string) => void;
  onState: (state: LiveState, note?: string) => void;
  /** Music quieter (true) or back to the volume it had (false). */
  duck: (on: boolean) => void;
  /** Loudness above which the user counts as talking. */
  gate: number;
  now?: () => number;
  later?: (fn: () => void, ms: number) => unknown;
  cancel?: (t: unknown) => void;
};

type Call = { id?: string; name?: string; args?: Record<string, unknown> };

/**
 * One live voice chat with Puff. Start it from a press; every way it ends goes through stop(),
 * which releases the microphone, the speaker and the music volume, and frees the server lock.
 */
export class LiveSession {
  private readonly d: Required<Pick<LiveDeps, "now" | "later" | "cancel">> & LiveDeps;
  private state: LiveState | null = null;
  private sock: Sock | null = null;
  private mic: { stop(): void } | null = null;
  private spk: ReturnType<LiveDeps["speaker"]> | null = null;
  private ready = false;
  private ended = false;
  private locked = false;
  private ducked = false;
  private lastVoice = -Infinity;
  private limit: unknown;
  private youText = "";
  private puffText = "";
  private tools: ReturnType<typeof toolbox>;
  private applied = 0;
  private drafted = false;
  private paid = 0;
  private readonly cancelled = new Set<string>();

  constructor(deps: LiveDeps) {
    this.d = {
      now: () => Date.now(),
      later: (fn, ms) => setTimeout(fn, ms),
      cancel: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
      ...deps,
    };
    this.tools = toolbox(this.limitedSearch(), this.d.mine?.());
  }

  get current(): LiveState | null {
    return this.state;
  }

  private set(s: LiveState, note?: string) {
    if (this.state === s && !note) return;
    this.state = s;
    this.d.onState(s, note);
  }

  /** Starts the chat. Call it in the press handler: the speaker opens before the first await. */
  async start(): Promise<void> {
    if (this.state) return;
    this.set("connecting");
    this.spk = this.d.speaker(() => {
      if (this.state === "talking") this.set("listening");
      this.refreshDuck();
    });
    let mic: { stop(): void };
    try {
      mic = await this.d.mic((b64, rms) => this.onChunk(b64, rms));
    } catch {
      return this.stop("I need microphone access to talk with you.");
    }
    // Stopped while the browser was asking for the mic: stop() found no mic, so close it here.
    if (this.ended) return mic.stop();
    this.mic = mic;
    let t: TokenReply;
    try {
      t = await this.d.token();
    } catch {
      return this.stop("I can’t reach the server. Check your connection.");
    }
    if ("error" in t) return this.stop(t.message);
    // Stopped while the token was on its way: stop() already ran, so free the server's lock here.
    if (this.ended) return this.d.release();
    this.locked = true;
    let sock: Sock;
    try {
      sock = this.d.open(`${LIVE_WS}?access_token=${encodeURIComponent(t.token)}`);
    } catch {
      return this.stop("Voice chat couldn't connect.");
    }
    this.sock = sock;
    sock.binaryType = "arraybuffer"; // decoded at once, so messages stay in order
    sock.onopen = () => this.send({ setup: { model: `models/${t.model}` } }); // the token's locked setup wins
    sock.onmessage = (ev) => this.onMessage(ev.data);
    sock.onerror = () => {}; // onclose follows and says what happened
    sock.onclose = () => {
      if (!this.ended)
        this.stop(this.ready ? "Voice chat stopped: the connection closed." : "Voice chat couldn't connect. Try again later.");
    };
    this.limit = this.d.later(() => this.stop("Voice chat ended: time is up."), t.maxSeconds * 1000);
  }

  /** Ends the chat. Safe to call more than once and from any state. */
  stop(note?: string): void {
    if (this.ended) return;
    this.ended = true;
    this.d.cancel(this.limit);
    this.mic?.stop();
    this.mic = null;
    this.spk?.close();
    this.spk = null;
    const s = this.sock;
    this.sock = null;
    if (s) {
      s.onclose = null;
      s.onmessage = null;
      if (s.readyState <= 1) s.close(1000);
    }
    if (this.ducked) {
      this.ducked = false;
      this.d.duck(false);
    }
    this.flush();
    if (this.locked) this.d.release();
    this.set("ended", note);
  }

  private send(msg: unknown) {
    if (this.sock && this.sock.readyState === 1) this.sock.send(JSON.stringify(msg));
  }

  private onChunk(b64: string, rms: number) {
    if (this.ended) return;
    if (rms > this.d.gate) this.lastVoice = this.d.now();
    this.refreshDuck();
    if (this.ready) this.send({ realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: b64 } } });
  }

  /** Quieter while Puff plays audio or the user spoke in the last moment; back to normal otherwise. */
  private refreshDuck() {
    if (this.ended) return;
    const on = Boolean(this.spk?.busy) || this.d.now() - this.lastVoice < DUCK_HOLD_MS;
    if (on === this.ducked) return;
    this.ducked = on;
    this.d.duck(on);
  }

  private flush() {
    const you = this.youText.trim();
    const puff = this.puffText.trim();
    this.youText = "";
    this.puffText = "";
    if (you) this.d.onText("you", you);
    if (puff) this.d.onText("puff", puff);
  }

  private limitedSearch(): Search {
    return async (q) => {
      if (this.paid >= SESSION_SEARCHES) return { ok: false, reason: "session" };
      const r = await this.d.search(q);
      if (r.ok && !r.cached) this.paid += 1;
      return r;
    };
  }

  private onMessage(data: unknown) {
    if (this.ended) return;
    let m: Record<string, unknown>;
    try {
      const text = typeof data === "string" ? data : new TextDecoder().decode(data as ArrayBuffer);
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (m.setupComplete) {
      this.ready = true;
      this.set("listening");
      return;
    }
    if (m.serverContent && typeof m.serverContent === "object") this.onContent(m.serverContent as Record<string, unknown>);
    if (m.toolCall && typeof m.toolCall === "object") void this.onTools((m.toolCall as { functionCalls?: Call[] }).functionCalls);
    if (m.toolCallCancellation && typeof m.toolCallCancellation === "object") {
      const ids = (m.toolCallCancellation as { ids?: unknown }).ids;
      if (Array.isArray(ids)) ids.forEach((id) => typeof id === "string" && this.cancelled.add(id));
    }
    if (m.goAway) this.stop("Voice chat ended.");
  }

  private onContent(c: Record<string, unknown>) {
    const turn = c.modelTurn as { parts?: { inlineData?: { mimeType?: string; data?: unknown } }[] } | undefined;
    for (const p of turn?.parts ?? []) {
      const a = p?.inlineData;
      if (a && typeof a.data === "string" && (a.mimeType ?? "").startsWith("audio/pcm")) {
        this.spk?.play(a.data);
        this.set("talking");
      }
    }
    const heard = (c.inputTranscription as { text?: unknown } | undefined)?.text;
    if (typeof heard === "string") this.youText = (this.youText + heard).slice(-600);
    const said = (c.outputTranscription as { text?: unknown } | undefined)?.text;
    if (typeof said === "string") this.puffText = (this.puffText + said).slice(-600);
    if (c.interrupted) {
      // The user talked over Puff: stop at once and drop what was queued.
      this.spk?.clear();
      const cut = this.puffText.trim();
      if (cut && !/[.!?…]$/.test(cut)) this.puffText = cut + "…";
      this.flush();
      this.set("listening");
    }
    if (c.turnComplete) {
      this.flush();
      this.newTurn();
    }
    this.refreshDuck();
  }

  /** Each request gets fresh per-request limits, as in typed chat. The session search cap carries on. */
  private newTurn() {
    this.tools = toolbox(this.limitedSearch(), this.d.mine?.());
    this.applied = 0;
    this.drafted = false;
  }

  private async onTools(calls: Call[] | undefined) {
    if (!Array.isArray(calls)) return;
    // Show what was said so far first, so a playlist card comes after the request that asked for it.
    this.flush();
    const tools = this.tools;
    const responses: { id?: string; name: string; response: Record<string, unknown> }[] = [];
    for (const call of calls.slice(0, 8)) {
      const name = typeof call?.name === "string" ? call.name : "";
      const args = call?.args && typeof call.args === "object" ? call.args : {};
      // The same rules as typed chat: only searched songs, checked arguments, one playlist, nothing saved here.
      let response: Record<string, unknown>;
      try {
        response = await tools.handle(name, args as Record<string, unknown>);
      } catch {
        response = { error: "That failed. Say so plainly." };
      }
      if (this.ended) return;
      const id = typeof call?.id === "string" ? call.id : undefined;
      if (id && this.cancelled.has(id)) continue;
      if (tools === this.tools) this.apply(tools);
      responses.push({ ...(id ? { id } : {}), name: name.slice(0, 64), response });
    }
    if (responses.length) this.send({ toolResponse: { functionResponses: responses } });
  }

  private apply(tools: ReturnType<typeof toolbox>) {
    const out = tools.result();
    const fresh = out.actions.slice(this.applied);
    this.applied = out.actions.length;
    if (fresh.length) {
      const note = this.d.onActions(fresh);
      if (note) this.d.onText("puff", note);
      this.refreshDuck();
    }
    if (out.playlist && !this.drafted) {
      this.drafted = true;
      const draft = readDraft(out.playlist);
      if (draft) this.d.onDraft(draft);
    }
  }
}

/**
 * Reads a /api/search reply for a voice tool call. The reply came over the network, so each song is checked again.
 *
 * @param ok - whether the HTTP status was a success
 * @param json - the parsed body, of any shape
 */
export function readSearch(ok: boolean, json: unknown): SearchResult {
  const j = (json && typeof json === "object" ? json : {}) as { results?: unknown; cached?: unknown; error?: unknown };
  if (!ok) return { ok: false, reason: typeof j.error === "string" ? j.error.slice(0, 20) : "upstream" };
  const results = Array.isArray(j.results) ? j.results.map(parseTrack).filter((t) => t !== null) : [];
  return { ok: true, results, cached: j.cached === true };
}

/**
 * Reads the token route's reply. Anything unexpected becomes an error with a plain message.
 *
 * @param ok - whether the HTTP status was a success
 * @param json - the parsed body, of any shape
 */
export function readTokenReply(ok: boolean, json: unknown): TokenReply {
  const j = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  if (ok && typeof j.token === "string" && typeof j.model === "string" && /^[\w.-]{3,60}$/.test(j.model)) {
    const secs = Number(j.maxSeconds);
    return { token: j.token, model: j.model, maxSeconds: Number.isFinite(secs) ? Math.min(900, Math.max(10, secs)) : 180 };
  }
  return {
    error: typeof j.error === "string" ? j.error.slice(0, 20) : "error",
    message: typeof j.message === "string" && j.message ? j.message.slice(0, 200) : "Voice chat couldn't start. Try again later.",
  };
}
