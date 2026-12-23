import engine from "./kokoro-engine.json" with { type: "json" };

/** Kokoro-82M at one fixed commit, so the files can't change under the sizes and hashes below. */
const MODEL_REVISION = "1939ad2a8e416c0acfeecc08a694d14ef25f2231";
const MODEL_ROOT = `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/${MODEL_REVISION}/`;

/** The version changes with either package: a new path keeps a browser from mixing old engine files with new code. */
export const ENGINE_DIR = `/vendor/kokoro/${engine.version}/`;

const CACHE_PREFIX = "jubeline-kokoro-";
/** Named after the model only, so an app update that changes the engine doesn't throw the download away. */
export const CACHE = CACHE_PREFIX + MODEL_REVISION.slice(0, 8);

export type ModelFile = { url: string; size: number; sha256: string };

const model = (path: string, size: number, sha256: string): ModelFile => ({ url: MODEL_ROOT + path, size, sha256 });

export const MODEL = model("onnx/model_quantized.onnx", 92_361_116, "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478");
export const VOCAB = model("tokenizer.json", 3_497, "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34");
const voiceFile = (name: string, sha256: string) => model(`voices/${name}.bin`, 522_240, sha256);
export const VOICE_FILES = {
  af_heart: voiceFile("af_heart", "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b"),
  af_bella: voiceFile("af_bella", "f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b"),
  am_michael: voiceFile("am_michael", "1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1"),
};

export const MODEL_FILES: ModelFile[] = [MODEL, VOCAB, ...Object.values(VOICE_FILES)];

/** Our own files, copied by scripts/copy-vendor.mjs. The sizes only drive the progress bar and the label. */
export const ENGINE_FILES = Object.entries(engine.files).map(([name, size]) => ({ url: ENGINE_DIR + name, size }));

export type Problem = "space" | "damaged" | "connection";

export class DownloadFailed extends Error {
  problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}

export type FileDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  caches: Pick<CacheStorage, "open" | "delete" | "keys">;
  /** Bytes the browser still lets us store, when it says. */
  freeBytes: () => Promise<number | undefined>;
  /** Our own files to keep as well, so the website can speak offline. The apps already ship them. */
  engine: { url: string; size: number }[];
  files?: ModelFile[];
};

export const downloadBytes = (engine: FileDeps["engine"], files: ModelFile[] = MODEL_FILES) =>
  [...files, ...engine].reduce((sum, f) => sum + f.size, 0);

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

export async function isDownloaded(deps: Pick<FileDeps, "caches" | "files">): Promise<boolean> {
  if (!(await deps.caches.keys()).includes(CACHE)) return false;
  const cache = await deps.caches.open(CACHE);
  const found = await Promise.all((deps.files ?? MODEL_FILES).map((f) => cache.match(f.url)));
  return found.every(Boolean);
}

export async function removeDownload({ caches }: Pick<FileDeps, "caches">): Promise<void> {
  const ours = (await caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX));
  await Promise.all(ours.map((name) => caches.delete(name)));
}

/** Reads a body of a known size, so a wrong or endless answer is cut off instead of filling memory. */
async function read(res: Response, size: number, exact: boolean, tick: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  if (!res.ok || !res.body) throw new DownloadFailed("connection");
  const reader = res.body.getReader();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (exact && got > size) {
      void reader.cancel().catch(() => {});
      throw new DownloadFailed("damaged");
    }
    pieces.push(value);
    tick(value.length);
  }
  if (exact && got !== size) throw new DownloadFailed("damaged");
  const whole = new Uint8Array(got);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}

/**
 * Fetches and checks every file, then keeps it. After a failure or a cancel nothing is left behind.
 *
 * @throws DownloadFailed, or the abort reason when `signal` fires
 */
export async function download(deps: FileDeps, signal: AbortSignal, onProgress: (done: number) => void): Promise<void> {
  const files = deps.files ?? MODEL_FILES;
  let done = 0;
  const tick = (bytes: number) => onProgress((done += bytes));
  try {
    await removeDownload(deps);
    const free = await deps.freeBytes();
    if (free !== undefined && free < downloadBytes(deps.engine, files)) throw new DownloadFailed("space");
    const cache = await deps.caches.open(CACHE);
    for (const file of deps.engine) {
      const res = await deps.fetch(file.url, { signal });
      // A compressed answer is read back at full size, so only the model files are held to an exact one.
      const bytes = await read(res, file.size, false, tick);
      signal.throwIfAborted();
      await cache.put(file.url, new Response(bytes, { headers: { "content-type": res.headers.get("content-type") ?? "" } }));
    }
    for (const file of files) {
      const res = await deps.fetch(file.url, { signal, credentials: "omit" });
      const bytes = await read(res, file.size, true, tick);
      if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== file.sha256) throw new DownloadFailed("damaged");
      signal.throwIfAborted();
      await cache.put(file.url, new Response(bytes));
    }
  } catch (err) {
    await removeDownload(deps).catch(() => {});
    signal.throwIfAborted();
    if (err instanceof DownloadFailed) throw err;
    throw new DownloadFailed((err as Error)?.name === "QuotaExceededError" ? "space" : "connection");
  }
}
