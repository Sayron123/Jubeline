import { NextResponse } from "next/server";
import { GeminiError, readAudio, runGemini, type GeminiResult } from "@/lib/puffAi";
import { HELP, parseBasic, type BasicIntent } from "@/lib/puffBasic";
import type { PuffAction, PuffContext, PuffResponse, RestReason } from "@/lib/puffTypes";
import { searchTracks } from "@/lib/search";
import { whoIs, type Who } from "@/lib/identity";
import { geminiRest, geminiRpm, leftToday, personCap, puffCap, puffPerIp } from "@/lib/server";

const NO_STORE = { "Cache-Control": "no-store" };
const MODEL = /^[\w.-]{3,60}$/.test(process.env.GEMINI_MODEL ?? "") ? (process.env.GEMINI_MODEL as string) : "gemini-3.1-flash-lite";

const REST_TEXT: Record<RestReason, string> = {
  off: "AI is off.",
  no_key: "AI isn't set up yet.",
  cap: "Puff is resting. The AI limit for today is used up.",
  user_cap: "Puff is resting. You used your AI calls for today. They come back at midnight Pacific time.",
  limit: "Puff is resting. Too many requests, try again in a minute.",
  error: "Puff is resting. The AI isn't answering.",
};

async function reply(who: Who | null, body: Omit<PuffResponse, "aiRemaining">, status = 200) {
  return NextResponse.json({ ...body, aiRemaining: await leftToday("puff", who) } satisfies PuffResponse, { status, headers: NO_STORE });
}

// One request to Gemini. Counted against the daily cap and the per-minute cap.
async function callGemini(who: Who | null, body: Record<string, unknown>): Promise<GeminiResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("no key", 503, true);
  if (!geminiRpm.take()) throw new GeminiError("per-minute limit", 429, true);
  if (who && !(await personCap("puff", who).take())) throw new GeminiError("user cap", 429, true);
  if (!(await puffCap.take())) throw new GeminiError("daily cap", 429, true);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new GeminiError(`Gemini ${res.status}`, res.status);
  return (await res.json()) as GeminiResult;
}

function readContext(raw: unknown): PuffContext {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    playing: c.playing === true,
    title: s(c.title, 120),
    channel: s(c.channel, 80),
    queueLength: Math.min(9999, Math.max(0, Math.floor(num(c.queueLength, 0)))),
    volume: Math.min(100, Math.max(0, Math.round(num(c.volume, 70)))),
    shuffle: c.shuffle === true,
    repeat: c.repeat === "all" || c.repeat === "one" ? c.repeat : "off",
  };
}

function simpleActions(i: Exclude<BasicIntent, { type: "song" }>): PuffAction[] {
  return i.type === "control"
    ? [{ type: "control", command: i.command }]
    : [{ type: "volume", ...(i.set !== undefined ? { set: i.set } : { delta: i.delta }) }];
}

export async function POST(req: Request) {
  const who = await whoIs(req);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return await reply(who, { reply: "I couldn't read that.", actions: [], mode: "basic" }, 400);
  }
  const audio = body.audio === undefined ? null : readAudio(body.audio);
  if (body.audio !== undefined && !audio) {
    return await reply(who, { reply: "I couldn't use that recording. Try a shorter one.", actions: [], mode: "basic" }, 400);
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!audio && (!message || message.length > 300)) {
    return await reply(who, { reply: "Type up to 300 characters.", actions: [], mode: "basic" }, 400);
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!puffPerIp.take(ip)) {
    return await reply(who, { reply: "Slow down a little.", actions: [], mode: "basic" }, 429);
  }

  const basic = audio ? null : parseBasic(message);

  // Plain commands never need the AI, so they cost nothing and work offline from Gemini.
  if (basic && basic.type !== "song") {
    return await reply(who, { reply: basic.reply, actions: simpleActions(basic), mode: "basic" });
  }

  let rest: RestReason | undefined;
  if (body.ai === false) rest = "off";
  else if (!process.env.GEMINI_API_KEY) rest = "no_key";
  else if (Date.now() < geminiRest.until) rest = "limit";
  else if ((await puffCap.remaining()) <= 0) rest = "cap";
  else if (who && (await personCap("puff", who).remaining()) <= 0) rest = "user_cap";

  if (!rest) {
    try {
      const out = await runGemini(
        message,
        readContext(body.context),
        {
          call: (b) => callGemini(who, b),
          search: async (q) => {
            const r = await searchTracks(q, who);
            return r.ok ? { ok: true, results: r.results } : { ok: false, reason: r.reason };
          },
        },
        audio ?? undefined,
      );
      return await reply(who, { ...out, mode: "ai" });
    } catch (e) {
      if (e instanceof GeminiError) {
        if (e.local) rest = e.status === 503 ? "no_key" : e.message === "daily cap" ? "cap" : e.message === "user cap" ? "user_cap" : "limit";
        else if (e.status === 429) {
          geminiRest.until = Date.now() + 60_000;
          rest = "limit";
        } else rest = "error";
      } else rest = "error";
    }
  }

  // AI is unavailable: a typed "play <song>" still works through a plain search.
  if (basic && basic.type === "song") {
    const r = await searchTracks(basic.query, who);
    if (!r.ok) {
      const text = r.reason === "user_cap" ? "You used your searches for today. They come back at midnight Pacific time." : r.reason === "cap" ? "Search is off until reset (midnight Pacific time)." : r.reason === "no_key" ? "Search is not set up yet." : "Search failed. Try again.";
      return await reply(who, { reply: text, actions: [], mode: "basic", rest });
    }
    const track = r.results[0];
    if (!track) return await reply(who, { reply: `I couldn't find "${basic.query}".`, actions: [], mode: "basic", rest });
    return basic.mode === "now"
      ? reply(who, { reply: `Playing ${track.title}.`, actions: [{ type: "play", track }], mode: "basic", rest })
      : reply(who, { reply: `Queued ${track.title}.`, actions: [{ type: "queue", track, position: "end" }], mode: "basic", rest });
  }

  return await reply(who, { reply: `${REST_TEXT[rest ?? "error"]} ${HELP}`, actions: [], mode: "basic", rest });
}
