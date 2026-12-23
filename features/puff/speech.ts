import { SPEAKER_RATE } from "./audio.ts";
import { MAX_SPOKEN } from "./voices.ts";

/** Google's sound: 16-bit little-endian PCM, one channel, 24,000 samples a second. */
export const SOUND_TYPE = "audio/l16;rate=24000;channels=1";

const GOOGLE_TOKENS_PER_SECOND = 25;
const MAX_SECONDS = 40;
const SLACK_SECONDS = 5;
export const MAX_SOUND_TOKENS = MAX_SECONDS * GOOGLE_TOKENS_PER_SECOND;
const BYTES_PER_SAMPLE = 2;
const MAX_BYTES = (MAX_SECONDS + SLACK_SECONDS) * SPEAKER_RATE * BYTES_PER_SAMPLE;

const ALLOWED_STYLES: Record<string, string> = {
  friendly: "warm and friendly",
  short: "calm and clear",
  playful: "cheerful and playful",
  plain: "neutral and clear",
};

export function readText(raw: unknown): string | "long" | null {
  if (typeof raw !== "string") return null;
  if (raw.length > MAX_SPOKEN) return "long";
  // Google reads `<laugh>` and the like as directions, and song titles can hold them.
  const text = raw
    .replace(/[<>\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(text) ? text : null;
}

export function speechRequest(o: { model: string; text: string; googleVoice: string; tone: unknown }) {
  const style = (typeof o.tone === "string" && Object.hasOwn(ALLOWED_STYLES, o.tone) && ALLOWED_STYLES[o.tone]) || ALLOWED_STYLES.friendly;
  return {
    model: o.model,
    input: [
      {
        type: "user_input",
        content: [{ type: "text", text: o.text, annotations: [{ type: "speech_metadata", style }] }],
      },
    ],
    response_format: { type: "audio", mime_type: "audio/l16", sample_rate: SPEAKER_RATE },
    generation_config: { speech_config: [{ voice: o.googleVoice }], max_output_tokens: MAX_SOUND_TOKENS },
    stream: true,
    // Google keeps requests for 1 to 55 days unless this is off.
    store: false,
  };
}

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
    void reader.cancel().catch(() => {});
  }
}
