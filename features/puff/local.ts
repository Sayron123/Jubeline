import { desktop } from "@/features/dev/bridge";
import { isIos } from "@/features/install/install";
import type { Cfg } from "@/features/settings/cfg";
import { safeUrl } from "@/features/settings/safe";
import type { PuffContext, PuffResponse } from "./types";
import { parseBasic } from "./basic";
import { authHeaders } from "@/features/auth/headers";
import { readKey } from "@/features/auth/keys";
import { api } from "@/shared/lib/site";
import { openSpeaker } from "./audio";
import { makeVoice } from "./voice";

export function localOk() {
  return (
    typeof window !== "undefined" &&
    !isIos() &&
    (desktop() || document.documentElement.dataset.docker === "1" || /Chrom(e|ium)\//.test(navigator.userAgent))
  );
}

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

function system(cfg: Cfg, ctx: PuffContext) {
  return (
    "You are Puff, a music player assistant. Tone " +
    cfg.tone +
    ". Language " +
    (cfg.lang || "auto") +
    ". To control playback reply ONLY with one command: play <song>, queue <song>, next, pause, resume, previous, volume <0-100>, shuffle, repeat. Otherwise answer normally. Player data: " +
    JSON.stringify(ctx)
  );
}

async function anthropic(cfg: Cfg, msg: string, ctx?: PuffContext): Promise<string> {
  const key = await readKey("anthropic").catch(() => "");
  if (!key) throw new Error("Add your Anthropic API key in Settings.");
  const res = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: cfg.amodel,
      max_tokens: ctx ? 180 : 12,
      ...(ctx ? { system: system(cfg, ctx) } : {}),
      messages: [{ role: "user", content: msg }],
    }),
  });
  if (!res.ok) throw new Error("Model unavailable");
  const block = ((await res.json()).content as { type: string; text?: string }[] | undefined)?.find(
    (b) => b.type === "text",
  );
  if (!block?.text?.trim()) throw new Error("Empty reply");
  return block.text.trim().slice(0, 1200);
}

async function complete(cfg: Cfg, msg: string, ctx?: PuffContext): Promise<string> {
  if (cfg.prov === "anthropic") {
    if (!localOk()) throw new Error("Invalid server");
    return anthropic(cfg, msg, ctx);
  }
  if (!localOk() || !safeUrl(cfg.url)) throw new Error("Invalid server");
  const messages = ctx ? [{ role: "system", content: system(cfg, ctx) }] : [];
  messages.push({ role: "user", content: msg });
  const key = await readKey("ai").catch(() => "");
  const res = await fetch(cfg.url.replace(/\/+$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: "Bearer " + key } : {}) },
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ model: cfg.model, messages, stream: false, max_tokens: ctx ? 180 : 12 }),
  });
  if (!res.ok) throw new Error("Model unavailable");
  const text = (await res.json()).choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("Empty reply");
  return text.trim().slice(0, 1200);
}

export async function testModel(cfg: Cfg) {
  await complete(cfg, "Reply with OK");
  return "Connected. The model replied.";
}

export async function askLocal(cfg: Cfg, msg: string, ctx: PuffContext): Promise<PuffResponse> {
  const reply = parseBasic(msg) ? msg : await complete(cfg, msg, ctx);
  const basic = parseBasic(reply);
  if (!basic) return { reply, mode: "ai", actions: [], aiRemaining: null };
  if (basic.type !== "song") return { reply: basic.reply, mode: "basic", actions: [basic], aiRemaining: null };
  const res = await api("/api/search?q=" + encodeURIComponent(basic.query), { headers: await authHeaders() });
  const data = await res.json();
  const track = data.results?.[0];
  if (!track) return { reply: data.message ?? "No songs found.", mode: "basic", actions: [], aiRemaining: null };
  const play = basic.mode === "now";
  return {
    reply: (play ? "Playing " : "Queued ") + track.title,
    mode: "ai",
    aiRemaining: null,
    actions: play ? [{ type: "play", track }] : [{ type: "queue", track, position: "end" }],
  };
}

const speaking = makeVoice({
  natural: async (body, signal) =>
    api("/api/puff/speak", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await authHeaders(true)) },
      body: JSON.stringify(body),
      signal,
    }),
  service: async ({ text, lang, url }, signal) => {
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
  free: (url) => URL.revokeObjectURL(url),
  lang: () => navigator.language,
});

const line = (cfg: Cfg, text: string) => ({
  text,
  voice: cfg.voice,
  tts: cfg.tts && safeUrl(cfg.tts) ? cfg.tts : "",
  tone: cfg.tone,
  lang: cfg.lang,
});

/** Gets the sound ready for a reply that is still to come. Call it in the press that asks for it, before any await. */
export function readyVoice(cfg: Cfg) {
  if (cfg.puff) speaking.prepare(line(cfg, ""));
}

/**
 * Says a reply in the voice from Settings, and stops the reply before it.
 *
 * @throws only when the person's own speech URL fails
 */
export async function speakReply(cfg: Cfg, text: string) {
  if (!cfg.puff) return; // Puff off means silent, whatever voice or speech URL is saved
  await speaking.speak(line(cfg, text));
}

/** Plays a short sample of the voice from Settings, and says which kind of voice was heard. */
export function tryVoice(cfg: Cfg) {
  readyVoice(cfg);
  return speaking.speak(line(cfg, "Hi, I’m Puff. What should we listen to?"), true);
}

export const stopSpeaking = speaking.stop;
