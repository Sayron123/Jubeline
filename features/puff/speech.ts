import { MAX_SPOKEN } from "./voices.ts";

/** Google's sound: 16-bit little-endian PCM, one channel, 24,000 samples a second. */
export const SOUND_TYPE = "audio/l16;rate=24000;channels=1";

/**
 * Most sound Google may make for one reply. It counts 25 tokens per second, so this is 40 seconds:
 * room for 280 characters in a slow language, and a firm top on the cost of one reply.
 */
export const MAX_SOUND_TOKENS = 1000;
/** The same top in bytes, with some slack, in case Google sends more than it was asked for. */
const MAX_BYTES = (MAX_SOUND_TOKENS / 25 + 5) * 24_000 * 2;

/** How Puff's tone sounds. Fixed texts: nothing the app sends reaches Google as an instruction. */
const STYLES: Record<string, string> = {
  friendly: "warm and friendly",
  short: "calm and clear",
  playful: "cheerful and playful",
  plain: "neutral and clear",
};

/**
 * Checks the text to read aloud.
 *
 * @returns the text, "long" when it is over the limit, or null when there is nothing to say.
 *   Angle brackets are dropped: Google reads `<laugh>` and the like as directions, and song titles can hold them.
 */
export function readText(raw: unknown): string | "long" | null {
  if (typeof raw !== "string") return null;
  if (raw.length > MAX_SPOKEN) return "long";
  const text = raw
    .replace(/[<>\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(text) ? text : null;
}

/**
 * The body for Google's `POST v1beta/interactions`, as its speech guide describes it.
 *
 * @param o.text - already checked by readText
 * @param o.voice - Google's name for the voice, from the list in voices.ts
 */
export function speechRequest(o: { model: string; text: string; voice: string; tone: unknown }) {
  const style = (typeof o.tone === "string" && Object.hasOwn(STYLES, o.tone) && STYLES[o.tone]) || STYLES.friendly;
  return {
    model: o.model,
    input: [
      {
        type: "user_input",
        content: [{ type: "text", text: o.text, annotations: [{ type: "speech_metadata", style }] }],
      },
    ],
    response_format: { type: "audio", mime_type: "audio/l16", sample_rate: 24_000 },
    generation_config: { speech_config: [{ voice: o.voice }], max_output_tokens: MAX_SOUND_TOKENS },
    stream: true,
    // Google keeps requests for 1 to 55 days unless this is off.
    store: false,
  };
}

/** The sound in one `data:` line of Google's event stream, or null for every other line. Throws on an error event. */
function soundIn(line: string): Uint8Array<ArrayBuffer> | null {
  if (!line.startsWith("data:")) return null;
  let event: { event_type?: unknown; delta?: { type?: unknown; data?: unknown } } | null;
  try {
    event = JSON.parse(line.slice(5));
  } catch {
    return null; // Not JSON, such as a closing [DONE].
  }
  if (event?.event_type === "error") throw new Error("Speech failed");
  const delta = event?.event_type === "step.delta" ? event.delta : undefined;
  if (delta?.type !== "audio" || typeof delta.data !== "string") return null;
  const bytes = Buffer.from(delta.data, "base64");
  return bytes.length ? new Uint8Array(bytes) : null;
}

/**
 * Turns Google's event stream into plain sound, piece by piece as it arrives.
 *
 * @throws when Google reports an error or the connection drops
 */
export async function* readSpeech(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array<ArrayBuffer>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let sent = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      text += done ? decoder.decode() + "\n" : decoder.decode(value, { stream: true });
      const lines = text.split(/\r?\n/);
      text = lines.pop() ?? "";
      for (const line of lines) {
        const sound = soundIn(line);
        if (!sound) continue;
        sent += sound.length;
        if (sent > MAX_BYTES) return;
        yield sound;
      }
      if (done) return;
    }
  } finally {
    // Also runs when the listener stops early, so Google can stop making sound nobody hears.
    void reader.cancel().catch(() => {});
  }
}
