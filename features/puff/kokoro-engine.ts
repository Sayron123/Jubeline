export type ToWorker = { type: "warm" } | { type: "say"; id: number; text: string; voice: string } | { type: "stop"; id: number };
export type FromWorker = { id: number; pcm?: ArrayBuffer; done?: boolean; error?: string };

export type EngineWorker = {
  postMessage: (msg: ToWorker) => void;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate: () => void;
};

const IDLE_MS = 3 * 60_000;

/**
 * Owns the worker that holds the model. It starts when first needed and is thrown away after a few quiet
 * minutes, which is the only way to give the model's memory back.
 */
export function makeEngine(spawn: () => EngineWorker, idleMs = IDLE_MS) {
  let worker: EngineWorker | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let lastId = 0;
  const waiting = new Map<number, ReadableStreamDefaultController<Uint8Array>>();

  function close() {
    clearTimeout(idle);
    worker?.terminate();
    worker = null;
    for (const out of waiting.values()) out.error(new Error("Voice engine stopped"));
    waiting.clear();
  }

  function restIfQuiet() {
    clearTimeout(idle);
    if (!waiting.size) idle = setTimeout(close, idleMs);
  }

  function finish(id: number, how: (out: ReadableStreamDefaultController<Uint8Array>) => void) {
    const out = waiting.get(id);
    if (!out) return;
    waiting.delete(id);
    how(out);
    restIfQuiet();
  }

  function running(): EngineWorker {
    if (worker) return worker;
    worker = spawn();
    worker.onmessage = ({ data }) => {
      if (data.pcm) waiting.get(data.id)?.enqueue(new Uint8Array(data.pcm));
      if (data.done) finish(data.id, (out) => out.close());
      if (data.error) finish(data.id, (out) => out.error(new Error(data.error)));
    };
    worker.onerror = close;
    return worker;
  }

  return {
    warm() {
      running().postMessage({ type: "warm" });
      restIfQuiet();
    },

    /** The sound of `text` as a stream of PCM, a piece per sentence. */
    say({ text, voice }: { text: string; voice: string }, signal: AbortSignal): Response {
      const id = ++lastId;
      const engine = running();
      clearTimeout(idle);
      const body = new ReadableStream<Uint8Array>({
        start(out) {
          waiting.set(id, out);
          signal.addEventListener(
            "abort",
            () => {
              if (!waiting.has(id)) return;
              engine.postMessage({ type: "stop", id });
              finish(id, (o) => o.error(signal.reason));
            },
            { once: true },
          );
          engine.postMessage({ type: "say", id, text, voice });
        },
        cancel: () => finish(id, () => {}),
      });
      return new Response(body);
    },

    close,
  };
}
