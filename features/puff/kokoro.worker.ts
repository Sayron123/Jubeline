import type * as Ort from "onnxruntime-web";
import { fromUrl } from "misaki-js";
import { CACHE, ENGINE_DIR, MODEL, VOCAB, VOICE_FILES } from "./kokoro-files.ts";
import { pieces, toPcm, tokenIds } from "./kokoro-speech.ts";
import type { FromWorker, ToWorker } from "./kokoro-engine.ts";

const STYLE_SIZE = 256;

/** Only reads what the Download button saved. Nothing here ever asks Hugging Face. */
async function saved(url: string): Promise<ArrayBuffer> {
  const res = await (await caches.open(CACHE)).match(url);
  if (!res) throw new Error("Not downloaded");
  return res.arrayBuffer();
}

async function load() {
  const base = new URL(ENGINE_DIR, self.location.origin).href;
  const [model, vocab] = await Promise.all([saved(MODEL.url), saved(VOCAB.url)]);
  const ort = (await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ /* @vite-ignore */ base + "ort.wasm.min.mjs")) as typeof Ort;
  ort.env.wasm.wasmPaths = base;
  // More threads need cross-origin isolation, which would stop the YouTube player.
  ort.env.wasm.numThreads = 1;
  const [session, phonemize] = await Promise.all([
    ort.InferenceSession.create(model, { executionProviders: ["wasm"] }),
    fromUrl(base + "g2p/")("us"),
  ]);
  const ids = (JSON.parse(new TextDecoder().decode(vocab)) as { model: { vocab: Record<string, number> } }).model.vocab;
  return { ort, session, phonemize, ids };
}

let loaded: ReturnType<typeof load> | undefined;
const ready = () =>
  (loaded ??= load().catch((err) => {
    loaded = undefined;
    throw err;
  }));

const styles = new Map<string, Float32Array>();

async function style(voice: string): Promise<Float32Array> {
  if (!Object.hasOwn(VOICE_FILES, voice)) throw new Error("No such voice");
  const have = styles.get(voice);
  if (have) return have;
  const next = new Float32Array(await saved(VOICE_FILES[voice as keyof typeof VOICE_FILES].url));
  styles.set(voice, next);
  return next;
}

const stopped = new Set<number>();
const send = (msg: FromWorker, transfer: Transferable[] = []) => self.postMessage(msg, { transfer });

async function say(id: number, text: string, voice: string) {
  const { ort, session, phonemize, ids } = await ready();
  const table = await style(voice);
  for (const piece of pieces(text)) {
    // Lets a "stop" sent meanwhile arrive: the model itself can't be interrupted.
    await new Promise((r) => setTimeout(r));
    if (stopped.has(id)) return;
    const tokens = tokenIds(phonemize(piece), ids);
    if (!tokens.length) continue;
    const at = tokens.length * STYLE_SIZE;
    const out = await session.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from([0, ...tokens, 0], BigInt), [1, tokens.length + 2]),
      style: new ort.Tensor("float32", table.slice(at, at + STYLE_SIZE), [1, STYLE_SIZE]),
      speed: new ort.Tensor("float32", [1], [1]),
    });
    const pcm = toPcm(out.waveform.data as Float32Array);
    send({ id, pcm }, [pcm]);
  }
}

let queue: Promise<unknown> = Promise.resolve();

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "stop") return void stopped.add(data.id);
  if (data.type === "warm") return void ready().catch(() => {});
  const { id, text, voice } = data;
  queue = queue.then(() =>
    say(id, text, voice).then(
      () => send({ id, done: true }),
      (err) => send({ id, error: String(err) }),
    ),
  );
};
