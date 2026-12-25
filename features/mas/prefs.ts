

export type MascotState = "idle" | "listening" | "speaking" | "thinking" | "resting";

export const STATE_VALUE: Record<MascotState, number> = { idle: 0, listening: 1, speaking: 2, thinking: 3, resting: 4 };

export const ACCESSORIES = ["none", "headphones", "bow", "hat"] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export const COLORS = ["#ffffff", "#ffd6e7", "#ffe8a3", "#c9f0d8", "#cfe3ff", "#e3d4ff"] as const;

/**
 * Characters drawn as sprite sheets, and their folder in public/mascots. To add one, put its art in a folder
 * and add a line here. See public/mascots/README.md.
 */
export const SPRITES: Record<string, string> = { kit: "puff", moon: "moon", sun: "sun" };

/** What a sprite character can do while it is idle or listening. "idle" is the default: the character does what it always did. */
export const SPRITE_MOVES = ["idle", "happy", "wave", "jump", "left", "right", "sad", "thinking", "waiting", "working"] as const;

/**
 * Pengu's animations, each a sprite sheet in public/mascots/pengu (see pengu.json there, which a test compares with
 * this). `id` is also the name of the sheet. "idle" is the default: what he does depends on the state, see PENGU_STATE.
 * `frames` all last `ms / frames` and the loop is seamless.
 */
export const PENGU_MOVES = [
  { id: "idle", name: "Idle", frames: 68, ms: 2840 },
  { id: "chill", name: "Chilling", frames: 96, ms: 4000 },
  { id: "pillow", name: "Pillow hug", frames: 77, ms: 3200 },
  { id: "sunshine", name: "Good morning", frames: 60, ms: 2500 },
  { id: "sleep", name: "Sleeping", frames: 91, ms: 3800 },
  { id: "guitar", name: "Guitar", frames: 90, ms: 3750 },
  { id: "walk", name: "Walk", frames: 58, ms: 2400 },
  { id: "jump", name: "Jump", frames: 43, ms: 1800 },
] as const;

/** Columns of every Pengu sheet. Frames go left to right, then down, and are square. */
export const PENGU_COLUMNS = 10;

/** Pengu's frames in `look.webp`: frame n looks n * 22.5 degrees clockwise from up. */
export const PENGU_LOOK = 16;

/** What Pengu does in each state when the default is chosen. */
export const PENGU_STATE: Record<MascotState, string> = {
  idle: "idle",
  listening: "guitar",
  speaking: "sunshine",
  thinking: "pillow",
  resting: "sleep",
};

/** Every animation id that may be saved. Anything else becomes the default. */
export const MOVE_IDS: readonly string[] = [...new Set<string>([...SPRITE_MOVES, ...PENGU_MOVES.map((m) => m.id)])];

/**
 * The animation a character really plays, or undefined for the default.
 *
 * @param skin - the chosen character
 * @param id - the saved choice, which may belong to another character
 * @returns undefined when the choice is the default or this character does not have it, so the saved choice is kept
 *   and comes back when the character that has it is chosen again. Simple Puff and Rive files have none.
 */
export function moveOf(skin: string, id: string): string | undefined {
  if (id === "idle") return undefined;
  const own: readonly string[] = SPRITES[skin] ? SPRITE_MOVES : skin === "pengu" ? PENGU_MOVES.map((m) => m.id) : [];
  return own.includes(id) ? id : undefined;
}

/** The animation to mark in the picker: the one that really plays, which is the default when the saved one is not this character's. */
export function shownMove(skin: string, id: string): string {
  return moveOf(skin, id) ?? "idle";
}

/**
 * The Pengu animation to play now.
 *
 * @param state - what the mascot is doing
 * @param id - the saved choice
 * @returns the choice while idle or listening, when it is one of his. Otherwise what the state calls for.
 */
export function penguAnim(state: MascotState, id: string): string {
  const own = moveOf("pengu", id);
  return own && (state === "idle" || state === "listening") ? own : PENGU_STATE[state];
}

export type SkinRef =
  | { kind: "kit" }
  | { kind: "puff" }
  | { kind: "rive"; id: string; name: string; src: string }
  | { kind: "upload" };

export type MascotPrefs = {
  skin: string;
  color: string;
  accessory: Accessory;
  headphones: boolean;
  look: "smooth" | "sprites";
  /** The same choice for phones and tablets. It is separate, so a computer's Smooth never makes a phone work harder. */
  phoneLook: "smooth" | "sprites";
  /** What the mascot does while it is idle or music plays. See MOVE_IDS. */
  move: string;
  size: number;
  visible: boolean;
  x: number | null;
  y: number | null;
};

/** The mascot's width in pixels for the chosen size (80 to 260). On a phone it is a button in the bottom bar, so it stays small. */
export const mascotWidth = (size: number, phone = false) =>
  Math.round(phone ? 30 + (size - 80) * 0.07 : 56 + (size - 80) * 0.21);

export const DEFAULT_PREFS: MascotPrefs = {
  skin: "kit",
  color: COLORS[0],
  accessory: "headphones",
  headphones: true,
  look: "smooth",
  phoneLook: "sprites",
  move: "idle",
  size: 140,
  visible: true,
  x: null,
  y: null,
};

/** Which of the two animation styles counts. `lite` is true on phones and tablets (useLite). */
export const lookKey = (lite: boolean) => (lite ? "phoneLook" : "look");

/** Whether the mascot looks at the cursor. A phone has none, and the saved choice waits for a computer. */
export const follows = (mas: { follow: boolean }, touchOnly: boolean) => mas.follow && !touchOnly;

const KEY = "jubeline:mascot:v1";

export function loadPrefs(): MascotPrefs {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MascotPrefs> | null;
    if (!d || typeof d !== "object") return DEFAULT_PREFS;
    return {
      skin: typeof d.skin === "string" ? d.skin : DEFAULT_PREFS.skin,
      color: typeof d.color === "string" && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : DEFAULT_PREFS.color,
      accessory: ACCESSORIES.includes(d.accessory as Accessory) ? (d.accessory as Accessory) : DEFAULT_PREFS.accessory,
      headphones: d.headphones !== false,
      look: d.look === "sprites" ? "sprites" : "smooth",
      phoneLook: d.phoneLook === "smooth" ? "smooth" : "sprites",
      move: typeof d.move === "string" && MOVE_IDS.includes(d.move) ? d.move : DEFAULT_PREFS.move,
      size: typeof d.size === "number" ? Math.min(260, Math.max(80, d.size)) : DEFAULT_PREFS.size,
      visible: d.visible !== false,
      x: typeof d.x === "number" ? d.x : null,
      y: typeof d.y === "number" ? d.y : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: MascotPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {

  }
}

export async function loadManifest(): Promise<Extract<SkinRef, { kind: "rive" }>[]> {
  try {
    const res = await fetch("/mascots/manifest.json", { cache: "no-cache" });
    if (!res.ok) return [];
    const data = (await res.json()) as { skins?: { id?: unknown; name?: unknown; file?: unknown }[] };
    return (data.skins ?? [])
      .filter((s) => typeof s.id === "string" && typeof s.file === "string" && /^[\w.-]+\.riv$/.test(s.file as string))
      .map((s) => ({
        kind: "rive" as const,
        id: s.id as string,
        name: typeof s.name === "string" ? s.name : (s.id as string),
        src: `/mascots/${s.file as string}`,
      }));
  } catch {
    return [];
  }
}

const DB = "jubeline-mascot";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUpload(buf: ArrayBuffer, name: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put({ buf, name }, "upload");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadUpload(): Promise<{ buf: ArrayBuffer; name: string } | null> {
  try {
    const db = await open();
    const out = await new Promise<{ buf: ArrayBuffer; name: string } | null>((resolve, reject) => {
      const req = db.transaction("files").objectStore("files").get("upload");
      req.onsuccess = () => resolve((req.result as { buf: ArrayBuffer; name: string } | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return out;
  } catch {
    return null;
  }
}

export async function clearUpload(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete("upload");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {

  }
}
