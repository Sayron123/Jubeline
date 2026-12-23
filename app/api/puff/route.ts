import { personal, badKey } from "../../../features/auth/personal.ts";
import { GeminiError, readAudio, readContext, runGemini, transcribe, type GeminiResult } from "../../../features/puff/ai.ts";
import { HELP, parseBasic, type BasicIntent } from "../../../features/puff/basic.ts";
import type { PuffAction, PuffResponse, RestReason } from "../../../features/puff/types.ts";
import { searchTracks } from "../../../features/player/lib/search.ts";
import { hashIp, whoIs, type Who } from "../../../features/auth/identity.ts";
import { geminiRest, geminiRpm, leftToday, personCap, puffCap, puffPerIp } from "../../../shared/lib/server.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const MODEL = /^[\w.-]{3,60}$/.test(process.env.GEMINI_MODEL ?? "")
  ? (process.env.GEMINI_MODEL as string)
  : "gemini-3.1-flash-lite";

/** Longest one Gemini attempt may take. */
const ATTEMPT_MS = 15_000;
/** Time all the Gemini work of one request shares: every round, retry and search in between. */
const BUDGET_MS = 30_000;
/** With less than this left, no new attempt starts. */
const MIN_ATTEMPT_MS = 2_000;
/** Google's side failed and may work a moment later. Never 4xx: a retry cannot fix the request or a limit. */
const RETRY_STATUS = new Set([500, 502, 503, 504]);

/** Room for BUDGET_MS plus the YouTube searches. Vercel's Hobby plan allows more than this. */
export const maxDuration = 60;

const REST_TEXT: Record<RestReason, string> = {
  off: "AI is off.",
  no_key: "AI isn't set up yet.",
  cap: "Puff is resting. The AI limit for today is used up.",
  user_cap: "Puff is resting. You used your AI calls for today. They come back at midnight Pacific time.",
  limit: "Puff is resting. Too many requests, try again in a minute.",
  error: "Puff had a short problem. Please try again.",
};

function restOf(e: unknown): RestReason {
  if (!(e instanceof GeminiError)) {
    // A bug on our side. Only the error's class is logged: its message could hold what the person typed.
    console.error(`[puff] failed kind=${e instanceof Error ? e.name : "unknown"}`);
    return "error";
  }
  if (e.local)
    return e.status === 503
      ? "no_key"
      : e.message === "daily cap"
        ? "cap"
        : e.message === "user cap"
          ? "user_cap"
          : "limit";
  return e.status === 429 ? "limit" : "error";
}

async function respond(own: boolean, who: Who | null, body: Omit<PuffResponse, "aiRemaining">, status = 200) {
  return Response.json({ ...body, aiRemaining: own ? null : await leftToday("puff", who) } satisfies PuffResponse, {
    status,
    headers: NO_STORE,
  });
}

/**
 * One HTTP attempt at Gemini.
 * @param ms - time this attempt may take, the reading of the answer included
 * @throws GeminiError with the HTTP status, or status 0 and "timeout", "network" or "bad_response"
 */
async function fetchGemini(key: string, body: Record<string, unknown>, ms: number): Promise<GeminiResult> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) throw new GeminiError(`Gemini ${res.status}`, res.status);
    return (await res.json()) as GeminiResult;
  } catch (e) {
    if (e instanceof GeminiError) throw e;
    const name = e instanceof Error ? e.name : "";
    const kind = name === "TimeoutError" || name === "AbortError" ? "timeout" : name === "SyntaxError" ? "bad_response" : "network";
    throw new GeminiError(kind, 0);
  }
}

/**
 * Gemini for one request. Each call is one round: it takes one unit of the daily limits, however
 * many attempts it needs. A server error, timeout or network error is tried once more when there is
 * time and the per-minute limit allows it. Every failed attempt is logged without any personal data.
 * @param own - the person's own Gemini key, or null to use the shared key and its limits
 * @throws GeminiError; `local` is true when one of our own limits refused the call
 */
function geminiCaller(own: string | null, who: Who | null) {
  let round = 0;
  let deadline = 0;
  const fail = (e: GeminiError, ms: number) =>
    console.error(`[puff] gemini failed kind=${e.status || e.message} model=${MODEL} round=${round} ms=${ms}`);

  return async (body: Record<string, unknown>): Promise<GeminiResult> => {
    const key = own ?? process.env.GEMINI_API_KEY;
    if (!key) throw new GeminiError("no key", 503, true);
    deadline ||= Date.now() + BUDGET_MS;
    round += 1;
    if (deadline - Date.now() < MIN_ATTEMPT_MS) {
      const late = new GeminiError("timeout", 0);
      fail(late, 0);
      throw late;
    }
    if (!own && !geminiRpm.take()) throw new GeminiError("per-minute limit", 429, true);
    if (!own && who && !(await personCap("puff", who).take())) throw new GeminiError("user cap", 429, true);
    if (!own && !(await puffCap.take())) throw new GeminiError("daily cap", 429, true);

    for (let retried = false; ; retried = true) {
      const started = Date.now();
      try {
        return await fetchGemini(key, body, Math.max(1, Math.min(ATTEMPT_MS, deadline - started)));
      } catch (e) {
        const err = e as GeminiError;
        fail(err, Date.now() - started);
        // Jitter, so requests that failed together do not all come back together.
        const wait = 500 + Math.random() * 500;
        const again =
          !retried &&
          (RETRY_STATUS.has(err.status) || err.message === "timeout" || err.message === "network") &&
          deadline - Date.now() - wait >= MIN_ATTEMPT_MS &&
          (Boolean(own) || geminiRpm.take());
        if (!again) {
          // Set here, not by the caller: a later round's error may be swallowed once songs are chosen.
          if (!own && err.status === 429) geminiRest.until = Date.now() + 60_000;
          throw err;
        }
        await new Promise((done) => setTimeout(done, wait));
      }
    }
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
  const call = geminiCaller(own, who);
  if (body.ai === false) rest = "off";
  else if (!own && !process.env.GEMINI_API_KEY) rest = "no_key";
  else if (!own && Date.now() < geminiRest.until) rest = "limit";
  else if (!own && (await puffCap.remaining()) <= 0) rest = "cap";
  else if (!own && who && (await personCap("puff", who).remaining()) <= 0) rest = "user_cap";

  if (!rest && audio && body.transcribe === true) {
    try {
      const heard = await transcribe(
        { call },
        audio,
        typeof body.lang === "string" && /^[a-zA-Z-]{2,12}$/.test(body.lang) ? body.lang : undefined,
      );
      return await reply(who, { reply: "", heard, actions: [], mode: "ai" });
    } catch (e) {
      rest = restOf(e);
    }
    return await reply(who, { reply: REST_TEXT[rest], actions: [], mode: "basic", rest });
  }

  if (!rest) {
    try {
      const out = await runGemini(
        msg,
        readContext(body.context),
        {
          call,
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
      rest = restOf(e);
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
