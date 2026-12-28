import { desktop } from "@/features/dev/bridge";
import { isIos } from "@/features/install/install";
import type { Cfg } from "@/features/settings/cfg";
import { safeUrl } from "@/features/settings/safe";
import type { Library } from "./mine";
import type { PuffContext, PuffResponse } from "./types";
import { authHeaders } from "@/features/auth/headers";
import { readKey } from "@/features/auth/keys";
import { inLocalTime } from "@/shared/lib/quota";
import { api } from "@/shared/lib/site";
import { openSpeaker, toBase64 } from "./audio";
import { askOwn, hearOwn, readSearch, testOwn, type OwnDeps, type Recording } from "./own";
import { PuffError } from "./own-call";
import { kokoroSpeech, warmKokoro } from "./kokoro";
import { makeVoice } from "./voice";

const SEARCH_TIMEOUT_MS = 15_000;

export function localOk() {
  return (
    typeof window !== "undefined" &&
    !isIos() &&
    (desktop() || document.documentElement.dataset.docker === "1" || /Chrom(e|ium)\//.test(navigator.userAgent))
  );
}

/** Our server writes down a recording with Gemini. It never gets the keys of other AI services. */
export async function hearOnServer(cfg: Cfg, recording: Blob): Promise<PuffResponse> {
  const data = toBase64(new Uint8Array(await recording.arrayBuffer()));
  const res = await api("/api/puff", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await authHeaders(true)) },
    body: JSON.stringify({ audio: { mime: recording.type, data }, transcribe: true, ai: true, lang: cfg.lang }),
  });
  return res.json();
}

/** Tries the saved Gemini key once. Says what Google answered, ready to show. */
export async function testGemini(): Promise<string> {
  const res = await api("/api/puff", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await authHeaders(true)) },
    body: JSON.stringify({ test: true }),
  });
  return inLocalTime(((await res.json()) as PuffResponse).reply);
}

const own = (cfg: Cfg): OwnDeps => ({
  fetch: (url, init) => fetch(url, init),
  readKey,
  search: async (query) => {
    const headers = await authHeaders();
    return readSearch(() =>
      api("/api/search?q=" + encodeURIComponent(query), { headers, signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) }),
    );
  },
  gemini: (recording) => hearOnServer(cfg, recording),
});

export const testModel = (cfg: Cfg) => testOwn(cfg, own(cfg));
export const askLocal = (cfg: Cfg, msg: string, ctx: PuffContext, mine?: Library) =>
  askOwn(cfg, msg, ctx, { ...own(cfg), mine });
export const hearLocal = (cfg: Cfg, recording: Recording) => hearOwn(cfg, recording, own(cfg));

/** The message to show for a failure, or `other` when it was not written for people. */
export function shownError(err: unknown, other: string): string {
  const readable = err instanceof PuffError || (err instanceof Error && err.message === "Personal API keys require HTTPS.");
  return readable ? err.message : other;
}

const speaking = makeVoice({
  natural: async (body, signal) =>
    api("/api/puff/speak", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await authHeaders(true)) },
      body: JSON.stringify(body),
      signal,
    }),
  onDevice: kokoroSpeech,
  warmOnDevice: warmKokoro,
  ownServiceUrl: async ({ text, lang, url }, signal) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.any?.([signal, AbortSignal.timeout(15000)]) ?? signal,
    });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("audio/")) throw new Error("No audio");
    return URL.createObjectURL(await res.blob());
  },
  speaker: openSpeaker,
  synth: () => window.speechSynthesis,
  utterance: (text) => new SpeechSynthesisUtterance(text),
  audio: (url) => new Audio(url),
  freeUrl: (url) => URL.revokeObjectURL(url),
  lang: () => navigator.language,
});

const line = (cfg: Cfg, text: string) => ({
  text,
  voice: cfg.voice,
  ownService: cfg.tts && safeUrl(cfg.tts) ? cfg.tts : "",
  tone: cfg.tone,
  lang: cfg.lang,
});

/** Call it in the press that asks for a reply, before any await: browsers only let sound start from a press. */
export function readyVoice(cfg: Cfg) {
  if (cfg.puff) speaking.prepare(line(cfg, ""));
}

export async function speakReply(cfg: Cfg, text: string) {
  if (!cfg.puff) return;
  await speaking.speak(line(cfg, text));
}

export function tryVoice(cfg: Cfg) {
  readyVoice(cfg);
  return speaking.speak(line(cfg, "Hi, I’m Puff. What should we listen to?"), { evenIfResting: true });
}

export const stopSpeaking = speaking.stop;
