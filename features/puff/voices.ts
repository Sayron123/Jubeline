/**
 * The voices Puff can use: a few natural ones made by Google, and the ones on the device.
 * Plain data and functions, shared by the server route, Settings and the chat.
 */

/** Longest text the server reads aloud: the length of a Puff reply (see runGemini in ai.ts). */
export const MAX_SPOKEN = 280;

/** Natural voices are saved in the same setting as device voices, so their ids need a mark of their own. */
const PREFIX = "natural:";

/** `google` is Google's name for the voice. The label is the one word Google's voice list uses to describe it. */
export const NATURAL = [
  { id: "natural:Sulafat", google: "Sulafat", name: "Warm" },
  { id: "natural:Achird", google: "Achird", name: "Friendly" },
  { id: "natural:Puck", google: "Puck", name: "Upbeat" },
  { id: "natural:Achernar", google: "Achernar", name: "Soft" },
  { id: "natural:Algieba", google: "Algieba", name: "Smooth" },
] as const;

/** Whether a saved voice is a natural one. True as well for one a newer app added, so it falls back and is not silent. */
export const isNatural = (voice: string) => voice.startsWith(PREFIX);

export const naturalVoice = (voice: unknown) => NATURAL.find((v) => v.id === voice);

/** The parts of a SpeechSynthesisVoice used here. */
export type DeviceVoice = Pick<SpeechSynthesisVoice, "name" | "lang" | "voiceURI">;

/** Words that system makers put in the names of their newer, human-sounding voices. */
const GOOD = /\b(natural|online|neural|google|siri|premium|enhanced)\b/i;

const base = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];

/**
 * Sorts device voices, best first: the right language and a good voice, then the right language,
 * then good voices in other languages, then the rest. Voices that tie keep the device's order.
 *
 * @param lang - the app's language, such as "en" or "en-US"
 */
export function rankVoices<T extends DeviceVoice>(voices: readonly T[], lang: string): T[] {
  const score = (v: T) =>
    (base(v.lang) === base(lang) ? 4 : 0) +
    (GOOD.test(v.name) ? 2 : 0) +
    (v.lang.toLowerCase().replace("_", "-") === lang.toLowerCase() ? 1 : 0);
  return [...voices].sort((a, b) => score(b) - score(a));
}

/**
 * Cuts a text to what the server reads aloud, at the end of a sentence if there is one, or else between words.
 * Only replies from a person's own model get this long. The chat still shows all of it.
 */
export function clip(text: string, max = MAX_SPOKEN): string {
  const whole = text.trim();
  if (whole.length <= max) return whole;
  const part = whole.slice(0, max);
  const sentence = /^.*(?:[.!?…](?=\s|$)|[。！？])/su.exec(part)?.[0];
  return (sentence ?? part.replace(/\s+\S*$/, "")).trim();
}
