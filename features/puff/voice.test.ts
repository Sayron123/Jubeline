import { test } from "node:test";
import assert from "node:assert/strict";
import { makeVoice, type Line, type VoiceDeps } from "./voice.ts";

const NATURAL = "natural:Sulafat";
const line = (o: Partial<Line> = {}): Line => ({ text: "Hello there.", voice: NATURAL, ownService: "", tone: "friendly", lang: "", ...o });
const tick = () => new Promise((r) => setTimeout(r, 5));
const pcm = (bytes: number) => new Uint8Array(bytes).fill(1);

function feed(signal: AbortSignal) {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (out = c) });
  signal.addEventListener("abort", () => out.error(new Error("aborted")));
  return { res: new Response(body), push: (n: number) => out.enqueue(pcm(n)), end: () => out.close(), drop: () => out.error(new Error("lost")) };
}

function setup(o: Partial<VoiceDeps> = {}, voices = [{ name: "David", lang: "en-US", voiceURI: "david" }, { name: "Aria Online (Natural)", lang: "en-US", voiceURI: "aria" }]) {
  const log = { asked: [] as { text: string; voice: string }[], spoken: [] as string[], cancels: 0, freed: 0, paused: 0 };
  const speakers: { bytes: number; closed: boolean; finish: () => void }[] = [];
  const synth = {
    getVoices: () => voices,
    speak: (u: { text: string; voice: { voiceURI: string } }) => log.spoken.push(`${u.voice.voiceURI}: ${u.text}`),
    cancel: () => log.cancels++,
  };
  const voice = makeVoice({
    natural: async (body) => {
      log.asked.push(body);
      return new Response(pcm(20_000));
    },
    onDevice: async () => new Response(null, { status: 404 }),
    warmOnDevice: () => {},
    ownServiceUrl: async () => "blob:sound",
    speaker: (onIdle) => {
      const s = { bytes: 0, closed: false, busy: false, finish: () => ((s.busy = false), onIdle()) };
      speakers.push(s);
      return {
        play: (b64) => {
          s.bytes += Buffer.from(b64, "base64").length;
          s.busy = true;
        },
        clear: () => {},
        close: () => {
          assert.equal(s.closed, false, "a speaker is closed once");
          s.closed = true;
          s.busy = false;
        },
        get busy() {
          return s.busy;
        },
      };
    },
    synth: () => synth as unknown as SpeechSynthesis,
    utterance: (text) => ({ text }) as SpeechSynthesisUtterance,
    audio: () => ({ play: async () => {}, pause: () => log.paused++ }) as unknown as HTMLAudioElement,
    freeUrl: () => log.freed++,
    lang: () => "en-US",
    ...o,
  });
  return { voice, log, speakers };
}

test("a natural voice plays all of its sound, then closes the speaker", async () => {
  const { voice, log, speakers } = setup();
  voice.prepare(line());
  assert.equal(speakers.length, 1);
  const heard = voice.speak(line());
  await tick();
  assert.equal(speakers.length, 1);
  assert.equal(speakers[0].bytes, 20_000);
  assert.equal(speakers[0].closed, false);
  speakers[0].finish();
  assert.equal(await heard, "natural");
  assert.equal(speakers[0].closed, true);
  assert.deepEqual(log.asked, [{ text: "Hello there.", voice: NATURAL, tone: "friendly" }]);
  assert.deepEqual(log.spoken, []);
});

test("samples cut in half by the network are put back together", async () => {
  let f!: ReturnType<typeof feed>;
  const { voice, speakers } = setup({ natural: async (_, signal) => (f = feed(signal)).res });
  void voice.speak(line());
  await tick();
  f.push(9_601);
  f.push(3);
  await tick();
  assert.equal(speakers[0].bytes, 9_600);
  f.end();
  await tick();
  assert.equal(speakers[0].bytes, 9_604);
});

test("a refusal falls back to the best device voice, without an error, and is not asked again for a minute", async () => {
  let now = 1_000;
  let calls = 0;
  const { voice, log, speakers } = setup({ now: () => now, natural: async () => (calls++, new Response("{}", { status: 429 })) });
  assert.equal(await voice.speak(line()), "device");
  assert.deepEqual(log.spoken, ["aria: Hello there."]);
  assert.ok(speakers.every((s) => s.closed));
  assert.equal(await voice.speak(line()), "device");
  assert.equal(calls, 1);
  assert.equal(await voice.speak(line(), { evenIfResting: true }), "device");
  assert.equal(calls, 2);
  now += 60_001;
  await voice.speak(line());
  assert.equal(calls, 3);
});

test("no answer, no connection and no sound all fall back; without a device voice Puff stays silent", async () => {
  const lost = setup({ natural: async () => Promise.reject(new Error("offline")) });
  assert.equal(await lost.voice.speak(line()), "device");
  const empty = setup({ natural: async () => new Response(new Uint8Array(0)) });
  assert.equal(await empty.voice.speak(line()), "device");
  const slow = setup({ firstSoundMs: 10, natural: async (_, signal) => feed(signal).res });
  assert.equal(await slow.voice.speak(line()), "device");
  assert.ok(slow.speakers.every((s) => s.closed));
  assert.equal(await lost.voice.speak(line()), "device");
  assert.equal(lost.speakers.length, 1);
  const mute = setup({ natural: async () => new Response("{}", { status: 502 }) }, []);
  assert.equal(await mute.voice.speak(line()), "none");
  const bare = setup({ natural: async () => new Response("{}", { status: 502 }), synth: () => undefined });
  assert.equal(await bare.voice.speak(line()), "none");
  const noAudio = setup({ speaker: () => { throw new Error("no Web Audio"); } });
  assert.equal(await noAudio.voice.speak(line()), "device");
  assert.equal(noAudio.log.asked.length, 0);
});

test("a voice cut off half way is not said again by the device", async () => {
  let f!: ReturnType<typeof feed>;
  const { voice, log, speakers } = setup({ natural: async (_, signal) => (f = feed(signal)).res });
  const heard = voice.speak(line());
  await tick();
  f.push(10_000);
  await tick();
  f.drop();
  await tick();
  speakers[0].finish();
  assert.equal(await heard, "natural");
  assert.deepEqual(log.spoken, []);
});

test("a new reply stops the one being spoken", async () => {
  const signals: AbortSignal[] = [];
  const { voice, speakers } = setup({
    natural: async (_, signal) => {
      signals.push(signal);
      const f = feed(signal);
      f.push(10_000);
      return f.res;
    },
  });
  const first = voice.speak(line());
  await tick();
  assert.equal(speakers[0].closed, false);
  voice.prepare(line());
  assert.equal(speakers[0].closed, false);
  const second = voice.speak(line({ text: "Next." }));
  assert.equal(await first, "stopped");
  assert.equal(speakers[0].closed, true);
  assert.equal(signals[0].aborted, true);
  await tick();
  assert.equal(speakers[1].closed, false);
  voice.stop();
  assert.equal(await second, "stopped");
});

test("stop silences a reply on its way, and no other voice takes over", async () => {
  const { voice, log, speakers } = setup({ natural: async (_, signal) => feed(signal).res });
  voice.prepare(line());
  const heard = voice.speak(line());
  await tick();
  voice.stop();
  assert.equal(await heard, "stopped");
  assert.deepEqual(log.spoken, []);
  assert.ok(speakers.every((s) => s.closed));
  voice.prepare(line());
  assert.equal(speakers.length, 2);
  voice.stop();
  assert.ok(speakers.every((s) => s.closed));
});

test("a chosen device voice works as before, stops on request, and off is silent", async () => {
  const { voice, log, speakers } = setup();
  voice.prepare(line({ voice: "david" }));
  assert.equal(await voice.speak(line({ voice: "david" })), "device");
  assert.deepEqual(log.spoken, ["david: Hello there."]);
  assert.equal(log.cancels, 1);
  voice.stop();
  assert.equal(log.cancels, 2);
  assert.equal(await voice.speak(line({ voice: "gone" })), "none");
  assert.equal(await voice.speak(line({ voice: "" })), "none");
  assert.equal(speakers.length, 0);
  assert.equal(log.asked.length, 0);
});

test("a voice from a newer app uses the device's best one", async () => {
  const { voice, log } = setup();
  assert.equal(await voice.speak(line({ voice: "natural:Someone" })), "device");
  assert.equal(log.asked.length, 0);
});

test("the person's own speech service wins, stops on request, and its failure is reported", async () => {
  const { voice, log } = setup();
  assert.equal(await voice.speak(line({ ownService: "https://voice.test/say" })), "service");
  assert.equal(log.asked.length, 0);
  voice.stop();
  assert.equal(log.paused, 1);
  assert.equal(log.freed, 1);
  const bad = setup({ ownServiceUrl: async () => Promise.reject(new Error("No audio")) });
  await assert.rejects(bad.voice.speak(line({ ownService: "https://voice.test/say" })), /No audio/);
  const slow = setup({ ownServiceUrl: (_, signal) => new Promise((_r, no) => signal.addEventListener("abort", () => no(new Error("aborted")))) });
  const heard = slow.voice.speak(line({ ownService: "https://voice.test/say" }));
  slow.voice.stop();
  assert.equal(await heard, "stopped");
});

const HEART = "kokoro:af_heart";

test("an on-device voice plays what this device makes, and never asks Google", async () => {
  const made: { text: string; voice: string }[] = [];
  let warmed = 0;
  const { voice, log, speakers } = setup({
    warmOnDevice: () => warmed++,
    onDevice: async (body) => (made.push(body), new Response(pcm(20_000))),
  });
  voice.prepare(line({ voice: HEART }));
  assert.equal(warmed, 1);
  const heard = voice.speak(line({ voice: HEART, lang: "en" }));
  await tick();
  speakers[0].finish();
  assert.equal(await heard, "natural");
  assert.equal(speakers.length, 1);
  assert.deepEqual(made, [{ text: "Hello there.", voice: "af_heart" }]);
  assert.equal(log.asked.length, 0);
  assert.deepEqual(log.spoken, []);
});

test("a choice synced to a device without the download, a failure and a slow start use the device voice", async () => {
  let asked = 0;
  const missing = setup({ onDevice: async () => (asked++, new Response(null, { status: 404 })) });
  assert.equal(await missing.voice.speak(line({ voice: HEART })), "device");
  assert.deepEqual(missing.log.spoken, ["aria: Hello there."]);
  // No rest: the next reply must use the voices as soon as they are downloaded.
  assert.equal(await missing.voice.speak(line({ voice: HEART })), "device");
  assert.equal(asked, 2);
  const broken = setup({ onDevice: async () => Promise.reject(new Error("out of memory")) });
  assert.equal(await broken.voice.speak(line({ voice: HEART })), "device");
  const slow = setup({ onDeviceFirstSoundMs: 10, onDevice: async (_, signal) => feed(signal).res });
  assert.equal(await slow.voice.speak(line({ voice: HEART })), "device");
  assert.ok([missing, broken, slow].every((s) => s.speakers.every((p) => p.closed) && s.log.asked.length === 0));
});

test("stopping an on-device reply ends it, and no other voice takes over", async () => {
  let asked!: AbortSignal;
  const { voice, log, speakers } = setup({ onDevice: async (_, signal) => feed((asked = signal)).res });
  const heard = voice.speak(line({ voice: HEART }));
  await tick();
  voice.stop();
  assert.equal(await heard, "stopped");
  assert.equal(asked.aborted, true);
  assert.deepEqual(log.spoken, []);
  assert.ok(speakers.every((s) => s.closed));
});

test("a language the on-device voices can't speak goes to the device voice without loading them", async () => {
  let used = 0;
  const { voice, log, speakers } = setup(
    { onDevice: async () => (used++, new Response(pcm(20_000))), warmOnDevice: () => used++ },
    [{ name: "Angelo", lang: "fil-PH", voiceURI: "angelo" }, { name: "David", lang: "en-US", voiceURI: "david" }],
  );
  voice.prepare(line({ voice: HEART, lang: "fil" }));
  assert.equal(await voice.speak(line({ voice: HEART, lang: "fil" })), "device");
  assert.deepEqual(log.spoken, ["angelo: Hello there."]);
  assert.equal(used, 0);
  assert.equal(speakers.length, 0);
});
