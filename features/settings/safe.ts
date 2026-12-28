import { OLD_START, type Pair } from "../../shared/lib/sky.ts";
import { MOVE_IDS } from "../mas/prefs.ts";
import { defaults, type Cfg } from "./cfg.ts";

export const names = {
  play: "Start or pause",
  next: "Next",
  prev: "Previous",
  shf: "Shuffle",
  rep: "Repeat",
  up: "Volume up",
  down: "Volume down",
  mute: "Mute",
  full: "Full screen",
};

export type Action = keyof typeof names;
export const actions = Object.keys(names) as Action[];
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

/** Whether a saved value is a key the player can listen for: Space, an arrow, or one lowercase character. */
function usable(key: unknown): key is string {
  if (typeof key !== "string") return false;
  return Object.hasOwn(labels, key) || (/^[^\s\p{C}\p{M}]$/u.test(key) && key === key.toLowerCase());
}

/** What a key press means while a shortcut is being recorded. */
export type Press =
  | { do: "set"; key: string }
  | { do: "refuse"; why: string }
  /** `wait`: a modifier or a held key. `leave`: Tab, which must still move the focus. */
  | { do: "cancel" | "leave" | "wait" };

const MODIFIERS = ["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "NumLock", "ScrollLock", "Fn", "FnLock"];

export function readPress(
  ev: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "isComposing" | "repeat">,
): Press {
  if (ev.key === "Tab") return { do: "leave" };
  if (ev.repeat || MODIFIERS.includes(ev.key)) return { do: "wait" };
  if (ev.key === "Escape") return { do: "cancel" };
  // The player ignores these combinations, so such a shortcut would never run.
  if (ev.ctrlKey || ev.altKey || ev.metaKey)
    return { do: "refuse", why: "Your browser and system use Ctrl, Alt and Cmd combinations. Press one key on its own." };
  if (ev.key === "Enter") return { do: "refuse", why: "Enter presses the selected button. Press another key." };
  if (ev.isComposing || ["Dead", "Process", "Unidentified"].includes(ev.key))
    return { do: "refuse", why: "This key can’t be read on its own. Press another key." };
  const key = ev.key.toLowerCase();
  if (usable(key)) return { do: "set", key };
  const name = ev.key.replace(/([a-z])([A-Z])/g, "$1 $2");
  return { do: "refuse", why: `Your browser or system uses ${name}. Press another key.` };
}

/**
 * Keeps every saved shortcut that works. An unknown key, or one already used by an earlier action, is
 * replaced on its own: by that action's default, or by a free key when the default is taken.
 */
function cleanKeys(raw: unknown): Cfg["keys"] {
  const saved = Object(raw) as Record<Action, unknown>;
  const kept = new Map<Action, string>();
  const free = (key: unknown): key is string => usable(key) && ![...kept.values()].includes(key);
  for (const act of actions) if (free(saved[act])) kept.set(act, saved[act]);
  const spare = [...Object.values(defaults.keys), ..."abcdefghijklmnopqrstuvwxyz"];
  for (const act of actions) if (!kept.has(act)) kept.set(act, [defaults.keys[act], ...spare].find(free)!);
  return Object.fromEntries(actions.map((act) => [act, kept.get(act)])) as Cfg["keys"];
}

export function conflict(keys: Cfg["keys"], act: Action, key: string) {
  return actions.find((other) => other !== act && keys[other] === key);
}

/** Gives `act` this key. An action that already had it takes over the old key of `act`, so none is left without one. */
export function assign(keys: Cfg["keys"], act: Action, key: string): Cfg["keys"] {
  const other = conflict(keys, act, key);
  return { ...keys, ...(other && { [other]: keys[act] }), [act]: key };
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

/**
 * The saved colors. Settings are saved whole, so somebody who never touched the colors still holds the old start: they get
 * the new one. If only one of the two was changed, both stay, as they were picked to go together. The database allows no
 * new keys, so a value is all there is to tell by, also for a copy that an older app syncs.
 */
function colors(cfg: Partial<Cfg>): { accent: string; sky: Pair } {
  const old = OLD_START;
  const accent = color(cfg.accent, defaults.accent);
  // Settings saved before background colors existed tinted the background with the accent, so a chosen one carries over.
  if (!cfg.sky) {
    const picked = accent !== old.accent && accent !== defaults.accent;
    return picked ? { accent, sky: { top: accent, bottom: old.sky.bottom } } : { accent: defaults.accent, sky: defaults.sky };
  }
  const sky = { top: color(cfg.sky.top, defaults.sky.top), bottom: color(cfg.sky.bottom, defaults.sky.bottom) };
  const untouched = accent === old.accent && sky.top === old.sky.top && sky.bottom === old.sky.bottom;
  return untouched ? { accent: defaults.accent, sky: defaults.sky } : { accent, sky };
}

export function clean(raw: unknown): Cfg {
  const cfg = (raw ?? {}) as Partial<Cfg>;
  const mas = cfg.mas ?? defaults.mas;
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
    keys: cleanKeys(cfg.keys),
    top: cfg.top === true,
    thm: cfg.thm === "light" || cfg.thm === "system" ? cfg.thm : "dark",
    ...colors(cfg),
    glass: num(cfg.glass, defaults.glass),
    motion: bool(cfg.motion, defaults.motion),
    glow: bool(cfg.glow, defaults.glow),
    intensity: num(cfg.intensity, defaults.intensity, MIN_INTENSITY),
    mas: {
      skin: text(mas.skin, defaults.mas.skin),
      color: color(mas.color, defaults.mas.color),
      accessory: ["headphones", "none", "bow", "hat"].includes(mas.accessory) ? mas.accessory : defaults.mas.accessory,
      headphones: bool(mas.headphones, true),
      look: mas.look === "sprites" ? "sprites" : "smooth",
      phoneLook: mas.phoneLook === "smooth" ? "smooth" : "sprites",
      // A missing or unknown id (settings from before this existed, or from a newer app) becomes the default.
      move: typeof mas.move === "string" && MOVE_IDS.includes(mas.move) ? mas.move : defaults.mas.move,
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
