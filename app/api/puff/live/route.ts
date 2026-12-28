// Relative imports with extensions, so the route's test can load it with plain Node.
import { personal, badKey } from "../../../../features/auth/personal.ts";
import { hashIp, whoIs, type Who } from "../../../../features/auth/identity.ts";
import { readContext } from "../../../../features/puff/ai.ts";
import { liveSystem, originOk, readToken, tokenRequest } from "../../../../features/puff/live-token.ts";
import {
  LIVE,
  geminiRest,
  leftToday,
  liveCap,
  livePerIp,
  personCap,
  releaseLiveLock,
  takeLiveLock,
} from "../../../../shared/lib/server.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const TONES = ["short", "plain", "friendly", "playful"];

// Plain texts only: Google's error bodies, keys and tokens never reach a reply or a log.
const TEXT = {
  off: "Voice chat is off.",
  origin: "Voice chat is only for Jubeline.",
  no_key: "Voice chat isn't set up yet.",
  rate: "Slow down a little.",
  busy: "A voice chat is already open. Stop it first, or wait a few minutes.",
  cap: "Voice chat is used up for today. It comes back at midnight Pacific time.",
  user_cap: "You used your voice chats for today. They come back at midnight Pacific time.",
  limit: "Voice chat is resting. Try again in a minute.",
  error: "Voice chat couldn't start. Try again later.",
} as const;
type Code = keyof typeof TEXT;

const fail = (code: Code, status: number, message: string = TEXT[code]) =>
  Response.json({ error: code, message }, { status, headers: NO_STORE });

function ipOf(req: Request) {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

/** The person, or the visitor's hashed IP when there is no shared store, so the lock and caps always have a key. */
async function person(req: Request): Promise<Who> {
  return (await whoIs(req)) ?? { key: `g:${await hashIp(ipOf(req))}`, kind: "guest" };
}

/** Whether voice chat can start for this visitor, and how many sessions are left today (null with their own key). */
export async function GET(req: Request) {
  const own = personal(req, "gemini");
  const on = LIVE.on() && own !== false && Boolean(own || process.env.GEMINI_API_KEY);
  const left = !on ? 0 : own ? null : await leftToday("live", await person(req));
  return Response.json({ on, left, maxSeconds: LIVE.maxSeconds() }, { headers: NO_STORE });
}

/**
 * Gives the app a single-use Gemini Live token. The setup (model, system text, tools) is locked inside it,
 * and Google rejects the session's messages after the time limit.
 */
export async function POST(req: Request) {
  if (!LIVE.on()) return fail("off", 403);
  if (!originOk(req.headers.get("origin"), req.url)) return fail("origin", 403);
  const own = personal(req, "gemini");
  if (own === false) return badKey();
  const key = own ?? process.env.GEMINI_API_KEY;
  if (!key) return fail("no_key", 503);
  if (!livePerIp.take(await hashIp(ipOf(req)))) return fail("rate", 429);

  let body: Record<string, unknown> = {};
  try {
    const raw = await req.json();
    if (raw && typeof raw === "object") body = raw as Record<string, unknown>;
  } catch {
    // An empty body is fine: the defaults below apply.
  }

  const who = await person(req);
  if (!own) {
    if (Date.now() < geminiRest.until) return fail("limit", 429);
    if ((await personCap("live", who).remaining()) <= 0) return fail("user_cap", 429);
    if ((await liveCap.remaining()) <= 0) return fail("cap", 429);
  }
  if (!(await takeLiveLock(who))) return fail("busy", 409);
  if (!own) {
    // Taken only now, so a refused lock costs nothing. Person first: one person's use never spends the shared count.
    if (!(await personCap("live", who).take())) return (await releaseLiveLock(who), fail("user_cap", 429));
    if (!(await liveCap.take())) return (await releaseLiveLock(who), fail("cap", 429));
  }

  const model = LIVE.model();
  const maxSeconds = LIVE.maxSeconds();
  const system = liveSystem(readContext(body.context), {
    tone: typeof body.tone === "string" && TONES.includes(body.tone) ? body.tone : "friendly",
    lang: typeof body.lang === "string" && /^[a-zA-Z-]{2,12}$/.test(body.lang) ? body.lang : "auto",
  });
  let token: string | null = null;
  let status = 0;
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(tokenRequest({ model, system, maxSeconds, now: Date.now() })),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    if (res.ok) token = readToken(await res.json());
  } catch {
    token = null;
  }
  if (!token) {
    await releaseLiveLock(who);
    if (status === 429 && !own) geminiRest.until = Date.now() + 60_000;
    if (status !== 429) return fail("error", 502);
    return own
      ? fail("limit", 429, "Google says your own Gemini key reached its limit for voice chats. Try again later.")
      : fail("limit", 429);
  }
  return Response.json(
    { token, model, maxSeconds, left: own ? null : await leftToday("live", who) },
    { headers: NO_STORE },
  );
}

/** Frees the person's voice lock when a session ends, so the next one can start at once. */
export async function DELETE(req: Request) {
  if (!originOk(req.headers.get("origin"), req.url)) return fail("origin", 403);
  await releaseLiveLock(await person(req));
  return new Response(null, { status: 204, headers: NO_STORE });
}
