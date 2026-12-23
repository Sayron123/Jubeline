import { desktop } from "@/features/dev/bridge";
import { deviceOf } from "@/shared/lib/device";
import { inApp } from "@/shared/lib/site";
import { makeEngine, type EngineWorker } from "./kokoro-engine";
import { ENGINE_FILES, isDownloaded } from "./kokoro-files";
import { makeStore } from "./kokoro-store";

/** A PC that can keep the files and run the model. Phones are left out: they have too little memory for it. */
export function canRunKokoro(): boolean {
  if (typeof window === "undefined") return false;
  const { phone } = deviceOf(navigator.userAgent, navigator.maxTouchPoints, desktop() ? "desktop" : inApp ? "mobile" : null);
  return (
    !phone &&
    "caches" in window &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly === "object" &&
    typeof AudioContext !== "undefined" &&
    Boolean(globalThis.crypto?.subtle)
  );
}

const files = {
  fetch: (url: string, init: RequestInit) => fetch(url, init),
  caches: {
    open: (name: string) => caches.open(name),
    delete: (name: string) => caches.delete(name),
    keys: () => caches.keys(),
  },
  freeBytes: async () => {
    const room = await navigator.storage?.estimate?.();
    return room?.quota === undefined ? undefined : room.quota - (room.usage ?? 0);
  },
  engine: inApp ? [] : ENGINE_FILES,
};

export const kokoro = makeStore(files);

const engine = makeEngine(() => new Worker(new URL("./kokoro.worker.ts", import.meta.url), { type: "module" }) as unknown as EngineWorker);

export async function downloadKokoro() {
  // Asks the browser not to clear the files when the disk runs low.
  void navigator.storage?.persist?.().catch(() => {});
  await kokoro.start();
}

export async function deleteKokoro() {
  engine.close();
  await kokoro.remove();
}

/** Loads the model early, while the reply is still on its way. */
export function warmKokoro() {
  if (!canRunKokoro()) return;
  void isDownloaded(files).then((have) => have && engine.warm(), () => {});
}

/** The reply as sound made on this device, or a refusal when the voices aren't downloaded here. */
export async function kokoroSpeech({ text, voice }: { text: string; voice: string }, signal: AbortSignal): Promise<Response> {
  if (!canRunKokoro() || !(await isDownloaded(files))) return new Response(null, { status: 404 });
  signal.throwIfAborted();
  return engine.say({ text, voice }, signal);
}
