import { SPEAKER_RATE, toBase64, type Speaker } from "./audio.ts";
import { clip, isNatural, isOnDevice, naturalVoice, onDeviceSpeaks, onDeviceVoice, rankVoices } from "./voices.ts";

export type Line = {
  text: string;
  voice: string;
  ownService: string;
  tone: string;
  lang: string;
};

export type Heard = "natural" | "device" | "service" | "none" | "stopped";

export type VoiceDeps = {
  natural: (o: { text: string; voice: string; tone: string }, signal: AbortSignal) => Promise<Response>;
  onDevice: (o: { text: string; voice: string }, signal: AbortSignal) => Promise<Response>;
  /** Starts loading the on-device model ahead of the reply. */
  warmOnDevice: () => void;
  ownServiceUrl: (o: { text: string; lang: string; url: string }, signal: AbortSignal) => Promise<string>;
  speaker: (onIdle: () => void) => Speaker;
  synth: () => SpeechSynthesis | undefined;
  utterance: (text: string) => SpeechSynthesisUtterance;
  audio: (url: string) => HTMLAudioElement;
  freeUrl: (url: string) => void;
  lang: () => string;
  now?: () => number;
  firstSoundMs?: number;
  onDeviceFirstSoundMs?: number;
};

const FIRST_SOUND_MS = 5_000;
/** A cold start loads 90 MB first, and a long sentence alone takes several seconds. */
const ON_DEVICE_FIRST_SOUND_MS = 15_000;
const REST_AFTER_FAILURE_MS = 60_000;
const BYTES_PER_SAMPLE = 2;
const MIN_PIECE_SECONDS = 0.2;
const MIN_PIECE_BYTES = MIN_PIECE_SECONDS * SPEAKER_RATE * BYTES_PER_SAMPLE;

type Out = { play: Speaker["play"]; untilSilent: () => Promise<void>; close: () => void };

/**
 * `prepare` must run inside the press that sends a message, before any await: browsers let sound start later
 * only when it was opened by a press.
 */
export function makeVoice(deps: VoiceDeps) {
  const now = deps.now ?? Date.now;
  let current: AbortController | null = null;
  let ready: Out | null = null;
  let naturalRestsUntil = 0;

  function open(): Out | null {
    try {
      let closed = false;
      let onSilent = () => {};
      const speaker = deps.speaker(() => onSilent());
      return {
        play: (b64) => speaker.play(b64),
        untilSilent: () => new Promise((done) => (speaker.busy ? (onSilent = done) : done())),
        close: () => {
          if (closed) return;
          closed = true;
          speaker.close();
          onSilent();
        },
      };
    } catch {
      return null;
    }
  }

  function dropReady() {
    ready?.close();
    ready = null;
  }

  function stop() {
    current?.abort();
    current = null;
  }

  const speaksOnDevice = (line: Pick<Line, "voice" | "lang">) => !!onDeviceVoice(line.voice) && onDeviceSpeaks(line.lang);

  async function wasStreamed(
    ask: (signal: AbortSignal) => Promise<Response>,
    patienceMs: number,
    out: Out,
    signal: AbortSignal,
  ): Promise<boolean> {
    const req = new AbortController();
    const end = () => {
      req.abort();
      out.close();
    };
    signal.addEventListener("abort", end, { once: true });
    const late = setTimeout(() => req.abort(), patienceMs);
    let heard = false;
    try {
      const res = await ask(req.signal);
      if (!res.ok || !res.body) return false;
      const reader = res.body.getReader();
      let held: Uint8Array = new Uint8Array(0);
      for (;;) {
        const { done, value } = await reader.read();
        if (signal.aborted) return heard;
        if (value) {
          const both = new Uint8Array(held.length + value.length);
          both.set(held);
          both.set(value, held.length);
          held = both;
        }
        // Samples are two bytes. The network can cut one in half, so an odd byte waits for the next piece.
        const size = held.length - (held.length % BYTES_PER_SAMPLE);
        if (size && (done || size >= MIN_PIECE_BYTES)) {
          clearTimeout(late);
          heard = true;
          out.play(toBase64(held.subarray(0, size)));
          held = held.slice(size);
        }
        if (done) break;
      }
    } catch {} finally {
      clearTimeout(late);
      if (heard && !signal.aborted) await out.untilSilent();
      signal.removeEventListener("abort", end);
      out.close();
    }
    return heard;
  }

  async function wasHeardNaturally(line: Line, out: Out, signal: AbortSignal): Promise<boolean> {
    const o = { text: clip(line.text), voice: line.voice, tone: line.tone };
    const heard = await wasStreamed((req) => deps.natural(o, req), deps.firstSoundMs ?? FIRST_SOUND_MS, out, signal);
    if (!heard && !signal.aborted) naturalRestsUntil = now() + REST_AFTER_FAILURE_MS;
    return heard;
  }

  function wasHeardOnDevice(line: Line, out: Out, signal: AbortSignal): Promise<boolean> {
    const o = { text: clip(line.text), voice: onDeviceVoice(line.voice)!.file };
    return wasStreamed((req) => deps.onDevice(o, req), deps.onDeviceFirstSoundMs ?? ON_DEVICE_FIRST_SOUND_MS, out, signal);
  }

  function sayDevice(line: Line, signal: AbortSignal): boolean {
    const synth = deps.synth();
    if (!synth) return false;
    const voices = synth.getVoices();
    const voice = isNatural(line.voice) || isOnDevice(line.voice)
      ? rankVoices(voices, line.lang || deps.lang())[0]
      : voices.find((v) => v.voiceURI === line.voice);
    if (!voice) return false;
    const said = deps.utterance(line.text);
    said.voice = voice;
    said.lang = line.lang || voice.lang;
    signal.addEventListener("abort", () => synth.cancel(), { once: true });
    synth.cancel();
    synth.speak(said);
    return true;
  }

  async function sayOwnService(line: Line, signal: AbortSignal): Promise<void> {
    const url = await deps.ownServiceUrl({ text: line.text, lang: line.lang || deps.lang(), url: line.ownService }, signal);
    if (signal.aborted) return deps.freeUrl(url);
    const audio = deps.audio(url);
    const free = () => deps.freeUrl(url);
    audio.onended = audio.onerror = free;
    signal.addEventListener("abort", () => (audio.pause(), free()), { once: true });
    try {
      await audio.play();
    } catch (err) {
      free();
      throw err;
    }
  }

  return {
    prepare(line: Pick<Line, "voice" | "ownService" | "lang">) {
      dropReady();
      if (line.ownService || !line.voice) return;
      deps.synth()?.getVoices();
      const onDevice = speaksOnDevice(line);
      if (onDevice) deps.warmOnDevice();
      if (onDevice || (naturalVoice(line.voice) && now() >= naturalRestsUntil)) ready = open();
    },

    async speak(line: Line, { evenIfResting = false } = {}): Promise<Heard> {
      stop();
      const mine = (current = new AbortController());
      const { signal } = mine;
      const out = ready;
      ready = null;
      try {
        if (line.ownService) {
          out?.close();
          await sayOwnService(line, signal);
          return signal.aborted ? "stopped" : "service";
        }
        const onDevice = speaksOnDevice(line);
        if (onDevice || (naturalVoice(line.voice) && (evenIfResting || now() >= naturalRestsUntil))) {
          const use = out ?? open();
          const streamed = onDevice ? wasHeardOnDevice : wasHeardNaturally;
          if (use && (await streamed(line, use, signal))) return signal.aborted ? "stopped" : "natural";
          if (signal.aborted) return "stopped";
        } else out?.close();
        return line.voice && sayDevice(line, signal) ? "device" : "none";
      } catch (err) {
        if (signal.aborted) return "stopped";
        throw err;
      }
    },

    stop() {
      stop();
      dropReady();
    },
  };
}
