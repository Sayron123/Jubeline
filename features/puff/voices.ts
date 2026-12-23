export const MAX_SPOKEN = 280;

const NATURAL_ID_PREFIX = "natural:";

export const NATURAL = [
  { id: "natural:Sulafat", googleName: "Sulafat", label: "Warm" },
  { id: "natural:Achird", googleName: "Achird", label: "Friendly" },
  { id: "natural:Puck", googleName: "Puck", label: "Upbeat" },
  { id: "natural:Achernar", googleName: "Achernar", label: "Soft" },
  { id: "natural:Algieba", googleName: "Algieba", label: "Smooth" },
] as const;

export const isNatural = (voice: string) => voice.startsWith(NATURAL_ID_PREFIX);

export const naturalVoice = (voice: unknown) => NATURAL.find((v) => v.id === voice);

export type DeviceVoice = Pick<SpeechSynthesisVoice, "name" | "lang" | "voiceURI">;

const SOUNDS_HUMAN = /\b(natural|online|neural|google|siri|premium|enhanced)\b/i;

const base = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];

export function rankVoices<T extends DeviceVoice>(voices: readonly T[], lang: string): T[] {
  const score = (v: T) =>
    (base(v.lang) === base(lang) ? 4 : 0) +
    (SOUNDS_HUMAN.test(v.name) ? 2 : 0) +
    (v.lang.toLowerCase().replace("_", "-") === lang.toLowerCase() ? 1 : 0);
  return [...voices].sort((a, b) => score(b) - score(a));
}

export function clip(text: string, max = MAX_SPOKEN): string {
  const whole = text.trim();
  if (whole.length <= max) return whole;
  const part = whole.slice(0, max);
  const sentence = /^.*(?:[.!?…](?=\s|$)|[。！？])/su.exec(part)?.[0];
  return (sentence ?? part.replace(/\s+\S*$/, "")).trim();
}
