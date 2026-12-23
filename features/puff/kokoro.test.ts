import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import engineList from "./kokoro-engine.json" with { type: "json" };
import { makeEngine, type EngineWorker, type FromWorker, type ToWorker } from "./kokoro-engine.ts";
import { CACHE, ENGINE_FILES, MODEL_FILES, download, downloadBytes, isDownloaded, removeDownload, type FileDeps, type ModelFile } from "./kokoro-files.ts";
import { makeStore } from "./kokoro-store.ts";
import { MAX_SOUNDS, pieces, toPcm, tokenIds } from "./kokoro-speech.ts";

const tick = () => new Promise((r) => setTimeout(r, 5));
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const bytes = (n: number, fill = 1) => new Uint8Array(n).fill(fill);

const FILES: ModelFile[] = [
  { url: "https://model.test/model", size: 3000, sha256: sha(bytes(3000)) },
  { url: "https://model.test/voice", size: 1000, sha256: sha(bytes(1000)) },
];

function fakeCaches() {
  const all = new Map<string, Map<string, Response>>();
  return {
    all,
    keys: async () => [...all.keys()],
    delete: async (name: string) => all.delete(name),
    open: async (name: string) => {
      const held = all.get(name) ?? new Map<string, Response>();
      all.set(name, held);
      return { match: async (url: string) => held.get(url), put: async (url: string, res: Response) => void held.set(url, res) } as unknown as Cache;
    },
  };
}

/** Sends a body in pieces of 500 bytes, and stops with an error when the request is aborted. */
function body(data: Uint8Array, signal?: AbortSignal | null, hold?: Promise<void>) {
  let at = 0;
  return new Response(
    new ReadableStream({
      async pull(out) {
        if (at >= 500 && hold) await hold;
        if (signal?.aborted) return out.error(signal.reason);
        if (at >= data.length) return out.close();
        out.enqueue(data.slice(at, (at += 500)));
      },
    }),
  );
}

function setup(o: { serve?: (url: string, signal?: AbortSignal | null) => Response | Promise<Response>; free?: number; engine?: FileDeps["engine"] } = {}) {
  const caches = fakeCaches();
  const asked: string[] = [];
  const deps: FileDeps = {
    caches,
    files: FILES,
    engine: o.engine ?? [],
    freeBytes: async () => o.free,
    fetch: async (url, init) => {
      asked.push(url);
      if (o.serve) return o.serve(url, init.signal);
      return body(bytes(FILES.find((f) => f.url === url)?.size ?? 700), init.signal);
    },
  };
  return { deps, caches, asked };
}

const signal = () => new AbortController().signal;

test("looking at the voices never downloads; only start does, and it reports progress", async () => {
  const { deps, asked, caches } = setup({ engine: [{ url: "/engine.wasm", size: 700 }] });
  const store = makeStore(deps);
  const seen: string[] = [];
  store.subscribe(() => {
    const s = store.get()!;
    seen.push(s.step === "loading" ? `${s.done}/${s.total}` : s.step);
  });
  await tick();
  assert.deepEqual(store.get(), { step: "none", problem: undefined });
  assert.equal(await isDownloaded(deps), false);
  assert.deepEqual(asked, []);
  assert.equal(caches.all.size, 0);

  await store.start();
  assert.deepEqual(store.get(), { step: "ready" });
  assert.equal(seen[1], "0/4700");
  assert.ok(seen.includes("4700/4700"));
  assert.equal(await isDownloaded(deps), true);
  assert.deepEqual([...caches.all.get(CACHE)!.keys()], ["/engine.wasm", ...FILES.map((f) => f.url)]);
});

test("delete removes everything, including what an older version saved", async () => {
  const { deps, caches } = setup();
  const store = makeStore(deps);
  await store.start();
  await caches.open("jubeline-kokoro-old");
  await caches.open("jubeline-shell-v3");
  await store.remove();
  assert.deepEqual(store.get(), { step: "none" });
  assert.deepEqual([...caches.all.keys()], ["jubeline-shell-v3"]);
  await removeDownload(deps);
});

test("cancel stops the download, leaves nothing and shows no error", async () => {
  let release!: () => void;
  const hold = new Promise<void>((r) => (release = r));
  const { deps, caches } = setup({ serve: (_, signal) => body(bytes(3000), signal, hold) });
  const store = makeStore(deps);
  const running = store.start();
  await tick();
  assert.equal(store.get()?.step, "loading");
  store.cancel();
  release();
  await running;
  assert.deepEqual(store.get(), { step: "none", problem: undefined });
  assert.equal(caches.all.size, 0);
});

test("a changed, short or oversized file is refused and removed", async () => {
  for (const wrong of [bytes(3000, 2), bytes(2999), bytes(3001)]) {
    const { deps, caches } = setup({ serve: () => body(wrong) });
    await assert.rejects(download(deps, signal(), () => {}), { problem: "damaged" });
    assert.equal(caches.all.size, 0);
  }
});

test("a lost connection, a refusal and a full disk each say so", async () => {
  const offline = setup({ serve: () => Promise.reject(new TypeError("offline")) });
  await assert.rejects(download(offline.deps, signal(), () => {}), { problem: "connection" });
  const refused = setup({ serve: () => new Response("no", { status: 503 }) });
  await assert.rejects(download(refused.deps, signal(), () => {}), { problem: "connection" });
  const small = setup({ free: 100 });
  await assert.rejects(download(small.deps, signal(), () => {}), { problem: "space" });
  assert.deepEqual(small.asked, []);
  const full = setup();
  full.deps.caches.open = async () =>
    ({ put: async () => Promise.reject(new DOMException("full", "QuotaExceededError")) }) as unknown as Cache;
  const store = makeStore(full.deps);
  await store.start();
  assert.deepEqual(store.get(), { step: "none", problem: "space" });
});

test("the engine file sizes match the installed packages, and the download is about 94 MB", () => {
  for (const [name, size] of Object.entries(engineList.files)) {
    const from = name.startsWith("g2p/") ? "misaki-js/data/" + name.slice(4) : "onnxruntime-web/dist/" + name;
    assert.equal(statSync("node_modules/" + from).size, size, name);
  }
  const version = (pkg: string) => JSON.parse(String(readPackage(pkg))).version;
  assert.equal(engineList.version, `${version("onnxruntime-web")}-${version("misaki-js")}`);
  assert.equal(ENGINE_FILES.length, 9);
  assert.equal(Math.round(downloadBytes([], MODEL_FILES) / 1e6), 94);
});

const readPackage = (name: string) => readFileSync(`node_modules/${name}/package.json`);

function fakeWorker() {
  const sent: ToWorker[] = [];
  let ended = 0;
  const worker: EngineWorker = { postMessage: (m) => void sent.push(m), onmessage: null, onerror: null, terminate: () => void ended++ };
  const reply = (data: FromWorker) => worker.onmessage!({ data } as MessageEvent<FromWorker>);
  return { worker, sent, reply, ended: () => ended };
}

test("the engine streams a reply, and lets the worker go after quiet minutes", async () => {
  const w = fakeWorker();
  let spawned = 0;
  const engine = makeEngine(() => (spawned++, w.worker), 20);
  const res = engine.say({ text: "Hi.", voice: "af_heart" }, signal());
  w.reply({ id: 1, pcm: new Uint8Array([1, 2]).buffer });
  w.reply({ id: 1, done: true });
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), new Uint8Array([1, 2]));
  assert.equal(w.ended(), 0);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(w.ended(), 1);
  engine.warm();
  assert.equal(spawned, 2);
  engine.close();
});

test("stopping tells the worker and ends the stream at once; a crash ends it too", async () => {
  const w = fakeWorker();
  const engine = makeEngine(() => w.worker, 1_000);
  const stop = new AbortController();
  const res = engine.say({ text: "Hi.", voice: "af_heart" }, stop.signal);
  stop.abort(new Error("stopped"));
  await assert.rejects(res.arrayBuffer(), /stopped/);
  assert.deepEqual(w.sent.at(-1), { type: "stop", id: 1 });
  w.reply({ id: 1, pcm: new ArrayBuffer(2) });
  const next = engine.say({ text: "Again.", voice: "af_heart" }, signal());
  w.worker.onerror!(new Error("out of memory"));
  await assert.rejects(next.arrayBuffer());
  assert.equal(w.ended(), 1);
  engine.close();
});

test("a reply is voiced sentence by sentence, and a long opening is cut at a comma", () => {
  assert.deepEqual(pieces("Volume at 40."), ["Volume at 40."]);
  assert.deepEqual(pieces("Sure. Playing it now! Want more?"), ["Sure.", "Playing it now!", "Want more?"]);
  assert.deepEqual(pieces("It is 3.5 minutes long"), ["It is 3.5 minutes long"]);
  assert.deepEqual(pieces("I made you a chill playlist with twelve songs, from Ben&Ben to Lauv and more. Enjoy."), [
    "I made you a chill playlist with twelve songs,",
    "from Ben&Ben to Lauv and more.",
    "Enjoy.",
  ]);
  assert.deepEqual(pieces("  ...  "), []);
});

test("sounds become the model's numbers, and samples become 16-bit PCM", () => {
  assert.deepEqual(tokenIds("ab?a", { a: 1, b: 2 }), [1, 2, 1]);
  assert.equal(tokenIds("a".repeat(600), { a: 1 }).length, MAX_SOUNDS);
  assert.deepEqual([...new Int16Array(toPcm(new Float32Array([0, 1, -1, 2])))], [0, 32767, -32767, 32767]);
});
