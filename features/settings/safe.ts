import { defaults, type Cfg } from "./cfg.ts";

export const names = {
  play: "Play or pause",
  next: "Next",
  prev: "Previous",
  shf: "Shuffle",
  rep: "Repeat",
  up: "Volume up",
  down: "Volume down",
  mute: "Mute",
};

export type Action = keyof typeof names;
export const actions = Object.keys(names) as Action[];
export const choices = [
  " ",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  ..."abcdefghijklmnopqrstuvwxyz0123456789,./-=[]",
];
const labels: Record<string, string> = {
  " ": "Space",
  arrowup: "↑ Up",
  arrowdown: "↓ Down",
  arrowleft: "← Left",
  arrowright: "→ Right",
};

export function label(key: string) {
  return labels[key] ?? key.toUpperCase();
}

export function conflict(keys: Cfg["keys"], act: Action, key: string) {
  return actions.find((other) => other !== act && keys[other] === key);
}

export function safeUrl(raw: string) {
  try {
    const url = new URL(raw);
    const loop = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (
      (url.protocol === "https:" || (url.protocol === "http:" && loop)) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

const text = (val: unknown, fallback = "") => (typeof val === "string" && val.length <= 512 ? val : fallback);
const bool = (val: unknown, fallback: boolean) => (typeof val === "boolean" ? val : fallback);
const num = (val: unknown, fallback: number, low = 0, high = 100) =>
  typeof val === "number" && Number.isFinite(val) ? Math.max(low, Math.min(high, val)) : fallback;
const color = (val: unknown, fallback: string) => (/^#[\da-f]{6}$/i.test(text(val)) ? text(val) : fallback);

/** Below this the two background colors are too faint to tell apart. */
export const MIN_INTENSITY = 20;

export function clean(raw: unknown): Cfg {
  const cfg = (raw ?? {}) as Partial<Cfg>;
  const mas = cfg.mas ?? defaults.mas;
  const accent = color(cfg.accent, defaults.accent);
  const keys = Object.fromEntries(actions.map((act) => [act, cfg.keys?.[act]])) as Cfg["keys"];
  const valid = actions.every((act) => choices.includes(keys[act]) && !conflict(keys, act, keys[act]));
  return {
    puff: bool(cfg.puff, true),
    ai: bool(cfg.ai, true),
    mic: text(cfg.mic),
    sens: num(cfg.sens, defaults.sens),
    lang: text(cfg.lang),
    tone: cfg.tone && ["friendly", "short", "playful", "plain"].includes(cfg.tone) ? cfg.tone : defaults.tone,
    voice: text(cfg.voice),
    tts: safeUrl(text(cfg.tts)) ? text(cfg.tts) : "",
    local: cfg.local === true && safeUrl(text(cfg.url)),
    prov: cfg.prov === "anthropic" ? "anthropic" : "compat",
    amodel: /^[\w.-]{3,80}$/.test(text(cfg.amodel)) ? text(cfg.amodel) : defaults.amodel,
    url: safeUrl(text(cfg.url)) ? text(cfg.url) : defaults.url,
    model: text(cfg.model, defaults.model),
    keys: valid ? keys : defaults.keys,
    top: cfg.top === true,
    thm: cfg.thm === "light" || cfg.thm === "system" ? cfg.thm : "dark",
    accent,
    // Settings saved before these colors existed tinted the background with the accent, so a chosen one carries over.
    sky: {
      top: color(cfg.sky?.top, accent === defaults.accent ? defaults.sky.top : accent),
      bottom: color(cfg.sky?.bottom, defaults.sky.bottom),
    },
    glass: num(cfg.glass, defaults.glass),
    motion: bool(cfg.motion, defaults.motion),
    intensity: num(cfg.intensity, defaults.intensity, MIN_INTENSITY),
    mas: {
      skin: text(mas.skin, defaults.mas.skin),
      color: color(mas.color, defaults.mas.color),
      accessory: ["headphones", "none", "bow", "hat"].includes(mas.accessory) ? mas.accessory : defaults.mas.accessory,
      headphones: bool(mas.headphones, true),
      look: mas.look === "sprites" ? "sprites" : "smooth",
      size: num(mas.size, defaults.mas.size, 80, 260),
      visible: bool(mas.visible, true),
      follow: bool(mas.follow, true),
      x: typeof mas.x === "number" ? mas.x : null,
      y: typeof mas.y === "number" ? mas.y : null,
    },
  };
}

export function portable(raw: unknown) {
  const { lang, tone, voice, keys, thm, accent, sky, glass, motion, intensity, mas } = clean(raw);
  return { lang, tone, voice, keys, thm, accent, sky, glass, motion, intensity, mas };
}

/**
 * Applies a synced copy on top of local settings.
 *
 * @param local - settings already passed through clean()
 * @param remote - the stored copy, as the server returned it
 * @returns local settings with every synced value the copy holds. A key it lacks keeps its
 *   local value: an older version of the app may have saved it.
 */
export function merge(local: Cfg, remote: unknown): Cfg {
  const held = Object.entries(portable(remote)).filter(([key]) => key in Object(remote));
  return { ...local, ...Object.fromEntries(held) };
}
