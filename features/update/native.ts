import { desktop, invoke } from "@/features/dev/bridge";
import { offer, readNotes } from "./manifest";
import { updater, type Port, type Updater } from "./updater";

/** What Android's app injects into the page. Nothing here needs the @capacitor/core package. */
type Capacitor = {
  getPlatform?: () => string;
  PluginHeaders?: { name: string }[];
  nativePromise: <T>(plugin: string, method: string) => Promise<T>;
  addListener: <T>(plugin: string, event: string, heard: (data: T) => void) => { remove: () => Promise<void> };
};

const NAME = "AppUpdate";

const windowsOrMac: Port = {
  current: () => invoke<string>("app_version"),
  async check() {
    const found = await invoke<{ version: string; notes: string | null } | null>("check_update");
    return found && { version: found.version, notes: readNotes(found.notes) };
  },
  async install(tell) {
    const heard = (ev: Event) => tell((ev as CustomEvent<number>).detail);
    window.addEventListener("jubeline-update", heard);
    try {
      await invoke("install_update");
    } finally {
      window.removeEventListener("jubeline-update", heard);
    }
  },
};

const android = (cap: Capacitor): Port => ({
  current: async () => (await cap.nativePromise<{ version: string }>(NAME, "current")).version,
  async check() {
    const { code, manifest } = await cap.nativePromise<{ code: number; manifest: string }>(NAME, "check");
    return offer(manifest, code);
  },
  async install(tell) {
    const progress = cap.addListener<{ percent?: number; confirm?: boolean }>(NAME, "progress", (at) =>
      tell(at.confirm ? "confirm" : (at.percent ?? 0)),
    );
    try {
      await cap.nativePromise(NAME, "install");
    } finally {
      void progress.remove();
    }
  },
  allow: async () => (await cap.nativePromise<{ ok: boolean }>(NAME, "allow")).ok,
});

function port(): Port | null {
  if (typeof window === "undefined") return null;
  if (desktop()) return windowsOrMac;
  const cap = (window as Window & { Capacitor?: Capacitor }).Capacitor;
  const has = cap?.getPlatform?.() === "android" && cap.PluginHeaders?.some(({ name }) => name === NAME);
  return has ? android(cap) : null;
}

const KEY = "jubeline:update-closed";
const memory = {
  get() {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  },
  set(version: string) {
    try {
      localStorage.setItem(KEY, version);
    } catch {}
  },
};

const found = port();
/** Null on the website and on iPhone, which can't update from inside the app. */
export const updates: Updater | null = found && updater(found, memory);
