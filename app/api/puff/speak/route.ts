// Relative imports with extensions, so the route's test can load it with plain Node.
import { personal, badKey } from "../../../../features/auth/personal.ts";
import { hashIp, whoIs, type Who } from "../../../../features/auth/identity.ts";
import { originOk } from "../../../../features/puff/live-token.ts";
import { SOUND_TYPE, readSpeech, readText, speechRequest } from "../../../../features/puff/speech.ts";
import { naturalVoice } from "../../../../features/puff/voices.ts";
import { VOICE, personCap, voiceCap, voicePerIp, voiceRest } from "../../../../shared/lib/server.ts";

const NO_STORE = { "Cache-Control": "no-store" };
/** The longest valid request is far below this: 280 characters, a voice and a tone. */
const MAX_BODY = 4096;
/** Making 40 seconds of speech should take much less than this. */
const TIMEOUT_MS = 30_000;

// Plain texts only: Google's error bodies and keys never reach a reply or a log.
const TEXT = {
  off: "Natural voices are off.",
  origin: "Natural voices are only for Jubeline.",
  no_key: "Natural voices aren't set up yet.",
  rate: "Slow down a little.",
  bad: "Send a text and a voice from the list.",
  long: "That text is too long to read aloud.",
  cap: "Natural voices are used up for today. They come back at midnight Pacific time.",
  user_cap: "You used your natural voice replies for today. They come back at midnight Pacific time.",
  limit: "Natural voices are resting. Try again in a minute.",
  error: "The natural voice couldn't speak. Try again later.",
} as const;

const fail = (code: keyof typeof TEXT, status: number) =>
  Response.json({ error: code, message: TEXT[code] }, { status, headers: NO_STORE });

/** Whether this site offers natural voices to everyone. A person's own key works even when it doesn't. */
export function GET() {
  return Response.json({ on: VOICE.on() && Boolean(process.env.GEMINI_API_KEY) }, { headers: NO_STORE });
}

/**
 * Reads one Puff reply aloud: takes `{ text, voice, tone }` and streams back 24 kHz PCM sound.
 * The answer starts only once Google sent its first sound, so every failure before that is a plain error
 * the app can react to by using the device's voice.
 */
export async function POST(req: Request) {
  // Browsers always name the origin on a POST. Unlike the other Puff routes this one has no use without a page.
  const origin = req.headers.get("origin");
  if (!origin || !originOk(origin, req.url)) return fail("origin", 403);
  const own = personal(req, "gemini");
  if (own === false) return badKey();
  if (!own && !VOICE.on()) return fail("off", 403);
  const key = own ?? process.env.GEMINI_API_KEY;
  if (!key) return fail("no_key", 503);
  const ip = await hashIp((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown");
  if (!voicePerIp.take(ip)) return fail("rate", 429);

  if (Number(req.headers.get("content-length")) > MAX_BODY) return fail("long", 413);
  let body: Record<string, unknown> | null = null;
  try {
    body = await req.json();
  } catch {
    // Refused just below.
  }
  const voice = naturalVoice(body?.voice);
  const text = readText(body?.text);
  if (text === "long") return fail("long", 413);
  if (!text || !voice) return fail("bad", 400);

  if (!own) {
    if (Date.now() < voiceRest.until) return fail("limit", 429);
    // Without a shared store there is no `whoIs`, so guests are told apart by their hashed IP.
    const who: Who = (await whoIs(req)) ?? { key: `g:${ip}`, kind: "guest" };
    // Person first: one person's use never spends the shared count.
    if (!(await personCap("speak", who).take())) return fail("user_cap", 429);
    if (!(await voiceCap.take())) return fail("cap", 429);
  }

  let status = 0;
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(speechRequest({ model: VOICE.model(), text, voice: voice.google, tone: body?.tone })),
      cache: "no-store",
      redirect: "error",
      // Stops with the listener, who may start a new reply before this one is done.
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    status = res.status;
    if (res.ok && res.body) {
      const sound = readSpeech(res.body);
      const first = await sound.next();
      if (!first.done) return new Response(streamOf(first.value, sound), { headers: { ...NO_STORE, "Content-Type": SOUND_TYPE } });
    }
  } catch {
    // Answered below, without Google's own words.
  }
  if (status === 429 && !own) voiceRest.until = Date.now() + 60_000;
  return status === 429 ? fail("limit", 429) : fail("error", 502);
}

/** A stream of the first piece and then the rest. A failure after the first piece just ends the sound early. */
function streamOf(first: Uint8Array<ArrayBuffer>, rest: AsyncGenerator<Uint8Array<ArrayBuffer>>) {
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start: (out) => out.enqueue(first),
    async pull(out) {
      try {
        const { done, value } = await rest.next();
        if (done) out.close();
        else out.enqueue(value);
      } catch {
        out.close();
      }
    },
    cancel: async () => void (await rest.return(undefined)),
  });
}
