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

const ON_DEVICE_PREFIX = "kokoro:";

/** Kokoro voices that are made on this PC after a download. All three speak American English. */
export const ON_DEVICE = [
  { id: "kokoro:af_heart", file: "af_heart", label: "Heart" },
  { id: "kokoro:af_bella", file: "af_bella", label: "Bella" },
  { id: "kokoro:am_michael", file: "am_michael", label: "Michael" },
] as const;

export const isOnDevice = (voice: string) => voice.startsWith(ON_DEVICE_PREFIX);

export const onDeviceVoice = (voice: unknown) => ON_DEVICE.find((v) => v.id === voice);

/** An empty language means "detect it", which can't be known ahead of the reply. */
export const onDeviceSpeaks = (lang: string) => !lang || base(lang) === "en";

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
