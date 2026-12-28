import { START, type Pair } from "../../shared/lib/sky.ts";
import { DEFAULT_PREFS, type MascotPrefs } from "../mas/prefs.ts";

export type Cfg = {
  puff: boolean;
  ai: boolean;
  mic: string;
  sens: number;
  lang: string;
  tone: "friendly" | "short" | "playful" | "plain";
  voice: string;
  tts: string;
  local: boolean;
  prov: "compat" | "anthropic";
  amodel: string;
  url: string;
  model: string;
  keys: Record<"play" | "next" | "prev" | "shf" | "rep" | "up" | "down" | "mute" | "full", string>;
  top: boolean;
  thm: "dark" | "light" | "system";
  accent: string;
  /** Background colors. The accent does not touch them. */
  sky: Pair;
  glass: number;
  motion: boolean;
  /** Light around the video. Only on this device: the synced copy can't take new settings. */
  glow: boolean;
  intensity: number;
  /** `follow`: the mascot looks at the pointer. */
  mas: MascotPrefs & { follow: boolean };
};

/** Where one account's settings are kept on this device. */
export function cacheKey(owner: string) {
  return "jubeline:settings:" + owner;
}

export const defaults: Cfg = {
  puff: true,
  ai: true,
  mic: "",
  sens: 40,
  lang: "",
  tone: "friendly",
  voice: "",
  tts: "",
  local: false,
  prov: "compat",
  amodel: "claude-haiku-5-5",
  url: "http://localhost:11434/v1",
  model: "llama3.2",
  keys: { play: " ", next: "n", prev: "p", shf: "s", rep: "r", up: "arrowup", down: "arrowdown", mute: "m", full: "f" },
  top: false,
  thm: "dark",
  accent: START.accent,
  sky: START.sky,
  glass: 60,
  motion: true,
  glow: true,
  intensity: START.strength,
  mas: { ...DEFAULT_PREFS, follow: true },
};
