import { personal, badKey } from "@/features/auth/personal";
import { NextResponse } from "next/server";
import { GeminiError, readAudio, runGemini, transcribe, type GeminiResult } from "@/features/puff/ai";
import { HELP, parseBasic, type BasicIntent } from "@/features/puff/basic";
import type { PuffAction, PuffContext, PuffResponse, RestReason } from "@/features/puff/types";
import { searchTracks } from "@/features/player/lib/search";
import { hashIp, whoIs, type Who } from "@/features/auth/identity";
import { geminiRest, geminiRpm, leftToday, personCap, puffCap, puffPerIp } from "@/shared/lib/server";

const NO_STORE = { "Cache-Control": "no-store" };
const MODEL = /^[\w.-]{3,60}$/.test(process.env.GEMINI_MODEL ?? "")
  ? (process.env.GEMINI_MODEL as string)
  : "gemini-3.1-flash-lite";

const REST_TEXT: Record<RestReason, string> = {
  off: "AI is off.",
  no_key: "AI isn't set up yet.",
  cap: "Puff is resting. The AI limit for today is used up.",
  user_cap: "Puff is resting. You used your AI calls for today. They come back at midnight Pacific time.",
  limit: "Puff is resting. Too many requests, try again in a minute.",
  error: "Puff is resting. The AI isn't answering.",
};

function restOf(e: unknown, own: boolean): RestReason {
  if (!(e instanceof GeminiError)) return "error";
  if (e.local)
    return e.status === 503
      ? "no_key"
      : e.message === "daily cap"
        ? "cap"
        : e.message === "user cap"
          ? "user_cap"
          : "limit";
  if (e.status === 429) {
    if (!own) geminiRest.until = Date.now() + 60_000;
    return "limit";
  }
  return "error";
}

async function respond(own: boolean, who: Who | null, body: Omit<PuffResponse, "aiRemaining">, status = 200) {
  return NextResponse.json({ ...body, aiRemaining: own ? null : await leftToday("puff", who) } satisfies PuffResponse, {
    status,
    headers: NO_STORE,
  });
}

async function callGemini(own: string | null, who: Who | null, body: Record<string, unknown>): Promise<GeminiResult> {
  const key = own ?? process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("no key", 503, true);
  if (!own && !geminiRpm.take()) throw new GeminiError("per-minute limit", 429, true);
  if (!own && who && !(await personCap("puff", who).take())) throw new GeminiError("user cap", 429, true);
  if (!own && !(await puffCap.take())) throw new GeminiError("daily cap", 429, true);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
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
  const yt = personal(req, "youtube");
  if (yt === false) return badKey();
  const own = personal(req, "gemini");
  if (own === false) return badKey();
  const reply = respond.bind(null, Boolean(own));
  const who = own && yt ? null : await whoIs(req);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return await reply(who, { reply: "I couldn't read that.", actions: [], mode: "basic" }, 400);
  }
  if (!body || typeof body !== "object")
    return reply(who, { reply: "Invalid request.", actions: [], mode: "basic" }, 400);
  const audio = body.audio === undefined ? null : readAudio(body.audio);
  if (body.audio !== undefined && !audio) {
    return await reply(
      who,
      { reply: "I couldn't use that recording. Try a shorter one.", actions: [], mode: "basic" },
      400,
    );
  }
  const msg = typeof body.message === "string" ? body.message.trim() : "";
  if (!audio && (!msg || msg.length > 300)) {
    return await reply(who, { reply: "Type up to 300 characters.", actions: [], mode: "basic" }, 400);
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!own && !puffPerIp.take(await hashIp(ip))) {
    return await reply(who, { reply: "Slow down a little.", actions: [], mode: "basic" }, 429);
  }

  const basic = audio ? null : parseBasic(msg);

  if (basic && basic.type !== "song") {
    return await reply(who, { reply: basic.reply, actions: simpleActions(basic), mode: "basic" });
  }

  let rest: RestReason | undefined;
  if (body.ai === false) rest = "off";
  else if (!own && !process.env.GEMINI_API_KEY) rest = "no_key";
  else if (!own && Date.now() < geminiRest.until) rest = "limit";
  else if (!own && (await puffCap.remaining()) <= 0) rest = "cap";
  else if (!own && who && (await personCap("puff", who).remaining()) <= 0) rest = "user_cap";

  if (!rest && audio && body.transcribe === true) {
    try {
      const heard = await transcribe(
        { call: (b) => callGemini(own, who, b) },
        audio,
        typeof body.lang === "string" && /^[a-zA-Z-]{2,12}$/.test(body.lang) ? body.lang : undefined,
      );
      return await reply(who, { reply: "", heard, actions: [], mode: "ai" });
    } catch (e) {
      rest = restOf(e, Boolean(own));
    }
    return await reply(who, { reply: REST_TEXT[rest], actions: [], mode: "basic", rest });
  }

  if (!rest) {
    try {
      const out = await runGemini(
        msg,
        readContext(body.context),
        {
          call: (b) => callGemini(own, who, b),
          search: async (q) => {
            const r = await searchTracks(q, who, yt);
            return r.ok ? { ok: true, results: r.results, cached: r.cached } : { ok: false, reason: r.reason };
          },
        },
        audio ?? undefined,
        {
          tone:
            typeof body.tone === "string" && ["short", "plain", "friendly", "playful"].includes(body.tone)
              ? body.tone
              : "friendly",
          lang: typeof body.lang === "string" && /^[a-zA-Z-]{2,12}$/.test(body.lang) ? body.lang : "auto",
        },
      );
      return await reply(who, { ...out, mode: "ai" });
    } catch (e) {
      rest = restOf(e, Boolean(own));
    }
  }

  if (basic && basic.type === "song") {
    const r = await searchTracks(basic.query, who, yt);
    if (!r.ok) {
      const text =
        r.reason === "user_cap"
          ? "You used your searches for today. They come back at midnight Pacific time."
          : r.reason === "cap"
            ? "Search is off until reset (midnight Pacific time)."
            : r.reason === "no_key"
              ? "Search is not set up yet."
              : "Search failed. Try again.";
      return await reply(who, { reply: text, actions: [], mode: "basic", rest });
    }
    const track = r.results[0];
    if (!track)
      return await reply(who, { reply: `I couldn't find "${basic.query}".`, actions: [], mode: "basic", rest });
    return basic.mode === "now"
      ? reply(who, { reply: `Playing ${track.title}.`, actions: [{ type: "play", track }], mode: "basic", rest })
      : reply(who, {
          reply: `Queued ${track.title}.`,
          actions: [{ type: "queue", track, position: "end" }],
          mode: "basic",
          rest,
        });
  }

  return await reply(who, { reply: `${REST_TEXT[rest ?? "error"]} ${HELP}`, actions: [], mode: "basic", rest });
}
