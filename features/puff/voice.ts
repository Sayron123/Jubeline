import { toBase64, type Speaker } from "./audio.ts";
import { clip, isNatural, naturalVoice, rankVoices } from "./voices.ts";

/** What to say, and how: the voice settings and the text. */
export type Line = {
  text: string;
  /** A natural voice's id, a device voice's `voiceURI`, or "" for silence. */
  voice: string;
  /** The person's own speech service. It wins over `voice`. "" when there is none. */
  tts: string;
  tone: string;
  /** The app's language, or "" to follow the voice. */
  lang: string;
};

/** What was heard. `stopped`: something else took over, or the chat closed. */
export type Heard = "natural" | "device" | "service" | "none" | "stopped";

export type VoiceDeps = {
  /** Asks our server for a natural voice. */
  natural: (o: { text: string; voice: string; tone: string }, signal: AbortSignal) => Promise<Response>;
  /** Asks the person's own speech service. Resolves to an address to play. */
  service: (o: { text: string; lang: string; url: string }, signal: AbortSignal) => Promise<string>;
  speaker: (onIdle: () => void) => Speaker;
  /** The device's own voices, when it has any. */
  synth: () => SpeechSynthesis | undefined;
  utterance: (text: string) => SpeechSynthesisUtterance;
  audio: (url: string) => HTMLAudioElement;
  /** Frees an address `service` gave. */
  free: (url: string) => void;
  /** The device's language, for picking a voice when the app has none set. */
  lang: () => string;
  now?: () => number;
  /** How long a natural voice may take before the first sound. After it the device's voice answers. */
  firstMs?: number;
};

const FIRST_MS = 5_000;
/** After a natural voice failed, replies go straight to the device's voice for this long, without asking again. */
const REST_MS = 60_000;
/** Sound is played in pieces of at least 0.2 seconds, so a slow network does not chop it up. */
const PIECE = 9_600;

type Out = { speaker: Speaker; idle: () => void; close: () => void };

/**
 * Says Puff's replies out loud, one at a time. A new line stops the one before it.
 *
 * `prepare` must run inside the press that sends a message, before any await: browsers let sound start later
 * only when it was opened by a press.
 */
export function makeVoice(deps: VoiceDeps) {
  const now = deps.now ?? Date.now;
  let current: AbortController | null = null;
  let ready: Out | null = null;
  let restUntil = 0;

  function open(): Out | null {
    try {
      let closed = false;
      const speaker = deps.speaker(() => out.idle());
      const out: Out = {
        speaker,
        idle: () => {},
        // Once: stopping and finishing can both get here, and closing a closed speaker is an error.
        close: () => {
          if (!closed) speaker.close();
          closed = true;
        },
      };
      return out;
    } catch {
      return null; // No Web Audio here.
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

  /** Reads the server's sound as it arrives. False when nothing was heard, so another voice can take the line. */
  async function sayNatural(line: Line, out: Out, signal: AbortSignal): Promise<boolean> {
    const req = new AbortController();
    const end = () => {
      req.abort();
      out.close();
      out.idle(); // Closing drops the queue without saying so.
    };
    signal.addEventListener("abort", end, { once: true });
    const late = setTimeout(() => req.abort(), deps.firstMs ?? FIRST_MS);
    let heard = false;
    try {
      const res = await deps.natural({ text: clip(line.text), voice: line.voice, tone: line.tone }, req.signal);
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
        const size = held.length - (held.length % 2);
        if (size && (done || size >= PIECE)) {
          clearTimeout(late);
          heard = true;
          out.speaker.play(toBase64(held.subarray(0, size)));
          held = held.slice(size);
        }
        if (done) break;
      }
    } catch {
      // Refused, too slow or cut off. What was already said is not said again.
    } finally {
      clearTimeout(late);
      if (!heard && !signal.aborted) restUntil = now() + REST_MS;
      // The sound is queued ahead: let it finish before closing the speaker.
      if (heard && !signal.aborted && out.speaker.busy) await new Promise<void>((done) => (out.idle = done));
      signal.removeEventListener("abort", end);
      out.close();
    }
    return heard;
  }

  function sayDevice(line: Line, signal: AbortSignal): boolean {
    const synth = deps.synth();
    if (!synth) return false;
    const voices = synth.getVoices();
    const voice = isNatural(line.voice)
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

  async function sayService(line: Line, signal: AbortSignal): Promise<void> {
    const url = await deps.service({ text: line.text, lang: line.lang || deps.lang(), url: line.tts }, signal);
    if (signal.aborted) return deps.free(url);
    const audio = deps.audio(url);
    const free = () => deps.free(url);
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
    /** Opens the sound for a line that comes later, and lets the device load its voices. Call it in a press. */
    prepare(line: Pick<Line, "voice" | "tts">) {
      dropReady();
      if (line.tts || !line.voice) return;
      deps.synth()?.getVoices();
      if (naturalVoice(line.voice) && now() >= restUntil) ready = open();
    },

    /**
     * Says a line, after stopping the one before it.
     *
     * @param retry - ask for a natural voice even if one just failed, for "Try it"
     * @throws only when the person's own speech service fails, so the chat can say which setting to check
     */
    async speak(line: Line, retry = false): Promise<Heard> {
      stop();
      const mine = (current = new AbortController());
      const { signal } = mine;
      const out = ready;
      ready = null;
      try {
        if (line.tts) {
          out?.close();
          await sayService(line, signal);
          return signal.aborted ? "stopped" : "service";
        }
        if (naturalVoice(line.voice) && (retry || now() >= restUntil)) {
          const use = out ?? open();
          if (use && (await sayNatural(line, use, signal))) return signal.aborted ? "stopped" : "natural";
          if (signal.aborted) return "stopped";
        } else out?.close();
        return line.voice && sayDevice(line, signal) ? "device" : "none";
      } catch (err) {
        if (signal.aborted) return "stopped";
        throw err;
      }
    },

    /** Silence at once, also for a line still on its way. */
    stop() {
      stop();
      dropReady();
    },
  };
}
