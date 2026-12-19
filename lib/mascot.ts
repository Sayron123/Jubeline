// Mascot skins and the saved choice. Pure data, no React.

export type MascotState = "idle" | "listening" | "speaking" | "thinking" | "resting";

// Number sent to a Rive state machine input named "state".
export const STATE_VALUE: Record<MascotState, number> = { idle: 0, listening: 1, speaking: 2, thinking: 3, resting: 4 };

export const ACCESSORIES = ["none", "headphones", "bow", "hat"] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export const COLORS = ["#ffffff", "#ffd6e7", "#ffe8a3", "#c9f0d8", "#cfe3ff", "#e3d4ff"] as const;

export type SkinRef =
  | { kind: "kit" } // the Puff sprite kit in /mascots/puff
  | { kind: "puff" } // simple drawn Puff
  | { kind: "rive"; id: string; name: string; src: string } // file listed in /mascots/manifest.json
  | { kind: "upload" }; // .riv the user picked, kept in IndexedDB

export type MascotPrefs = {
  skin: string; // "kit", "puff", "upload", or a manifest id
  color: string;
  accessory: Accessory;
  headphones: boolean; // kit skin only
  size: number; // px
  visible: boolean;
  x: number | null; // null = default corner
  y: number | null;
};

export const DEFAULT_PREFS: MascotPrefs = {
  skin: "kit",
  color: COLORS[0],
  accessory: "headphones",
  headphones: true,
  size: 140,
  visible: true,
  x: null,
  y: null,
};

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
    // storage full or blocked: the choice just won't persist
  }
}

// Reads /mascots/manifest.json: { "skins": [{ "id": "fox", "name": "Fox", "file": "fox.riv" }] }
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

// ---- uploaded .riv, kept in IndexedDB so it survives reloads ----------------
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
    // nothing stored
  }
}
