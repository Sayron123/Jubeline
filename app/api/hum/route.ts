// Relative imports with extensions, so the route's test can load it with plain Node.
import { hashIp, whoIs, type Who } from "../../../features/auth/identity.ts";
import { acrConfig, identifyRequest, readAnswer, readUpTo } from "../../../features/hum/acr.ts";
import { MAX_WAV_BYTES, checkWav } from "../../../features/hum/wav.ts";
import { originOk } from "../../../features/puff/live-token.ts";
import { humCap, humPerIp, humRest, personCap } from "../../../shared/lib/server.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const TIMEOUT_MS = 15_000;
const MAX_ANSWER = 512 * 1024;

export const maxDuration = 30;

// Plain texts only: ACRCloud's words, the keys and the recording never reach a reply or a log.
const TEXT = {
  off: "Hum search isn't set up here.",
  origin: "Hum search is only for Jubeline.",
  rate: "Slow down a little.",
  bad: "That recording can't be used. Try again.",
  long: "That recording is too long.",
  quiet: "Nothing heard. Hum a little louder or closer to the microphone.",
  cap: "Hum search is used up for today. It comes back at midnight Pacific time.",
  user_cap: "You used your hum searches for today. They come back at midnight Pacific time.",
  guest_cap: "You used your hum searches for today. Sign in for more, or try again after midnight Pacific time.",
  limit: "Hum search is resting. Try again later.",
  error: "Hum search isn't available right now. Try again later.",
} as const;

const fail = (code: keyof typeof TEXT, status: number) =>
  Response.json({ error: code, message: TEXT[code] }, { status, headers: NO_STORE });

const guestByIp = (hashedIp: string): Who => ({ key: `g:${hashedIp}`, kind: "guest" });

/** Whether this site offers hum search. The button stays hidden without it. */
export function GET() {
  return Response.json({ on: acrConfig() !== null }, { headers: NO_STORE });
}

/** Takes one recording as WAV and answers with up to five songs, best first. An empty list means no match. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || !originOk(origin, req.url)) return fail("origin", 403);
  const acr = acrConfig();
  if (!acr) return fail("off", 503);
  const ip = await hashIp((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown");
  if (!humPerIp.take(ip)) return fail("rate", 429);

  if (req.headers.get("content-type") !== "audio/wav") return fail("bad", 415);
  if (Number(req.headers.get("content-length")) > MAX_WAV_BYTES) return fail("long", 413);
  const wav = await readUpTo(req.body, MAX_WAV_BYTES).catch(() => undefined);
  if (wav === null) return fail("long", 413);
  const kind = wav ? checkWav(wav) : "bad";
  if (!wav || kind === "bad") return fail("bad", 400);
  if (kind === "silent") return fail("quiet", 422);

  if (Date.now() < humRest.until) return fail("limit", 429);
  const who = (await whoIs(req)) ?? guestByIp(ip);
  // Counted before the paid call, and the person first, so one person's use never spends the shared count.
  if (!(await personCap("hum", who).take())) return fail(who.kind === "guest" ? "guest_cap" : "user_cap", 429);
  if (!(await humCap.take())) return fail("cap", 429);

  try {
    const { url, body } = await identifyRequest(acr, wav);
    const res = await fetch(url, {
      method: "POST",
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    const raw = res.ok ? await readUpTo(res.body, MAX_ANSWER) : null;
    const answer = raw ? readAnswer(JSON.parse(new TextDecoder().decode(raw))) : ({ failed: "error", code: res.status } as const);
    if ("songs" in answer) return Response.json({ songs: answer.songs }, { headers: NO_STORE });
    if (answer.failed === "quiet") return fail("quiet", 422);
    // The number tells the owner what to fix: https://docs.acrcloud.com/sdk-reference/error-codes
    console.error(`[hum] ACRCloud failed code=${answer.code}`);
    if (answer.failed === "error") return fail("error", 502);
    humRest.until = Date.now() + (answer.failed === "busy" ? 30_000 : 10 * 60_000);
    return fail("limit", 429);
  } catch (e) {
    if (!req.signal.aborted) console.error(`[hum] ACRCloud failed kind=${e instanceof Error ? e.name : "unknown"}`);
    return fail("error", 502);
  }
}
