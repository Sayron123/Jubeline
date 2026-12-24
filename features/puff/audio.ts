/**
 * Audio for live voice: the microphone as 16 kHz PCM and the speaker for 24 kHz PCM, as Google's Live API wants them.
 * Plain Web Audio only. The worklet is built from a string here, so nothing is loaded from another site.
 */

export const MIC_RATE = 16_000;
export const SPEAKER_RATE = 24_000;

/** True when this browser has what live voice needs. Without it, the Talk button stays hidden. */
export function liveSupported(): boolean {
  return (
    typeof WebSocket !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    typeof AudioWorkletNode !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

/** Base64 for a byte array, in pieces so long arrays do not overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Turns base64 16-bit little-endian PCM into samples between -1 and 1.
 * Returns an empty array for text that is not base64, so a bad chunk is skipped and never throws.
 */
export function pcmToFloat(b64: string): Float32Array<ArrayBuffer> {
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    return new Float32Array(0);
  }
  const out = new Float32Array(bin.length >> 1);
  for (let i = 0; i < out.length; i++) {
    const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    out[i] = (v >= 0x8000 ? v - 0x10000 : v) / 0x8000;
  }
  return out;
}

/**
 * Runs in the audio thread: averages the input down to 16 kHz, cuts it into 100 ms chunks of 16-bit PCM,
 * and posts each chunk with its loudness (RMS), which the session uses to duck the music while the user talks.
 */
const WORKLET = `
class PuffMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / ${MIC_RATE};
    this.buf = new Int16Array(${MIC_RATE / 10});
    this.n = 0; this.acc = 0; this.cnt = 0; this.pos = 0; this.sq = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.cnt++; this.pos++;
      if (this.pos >= this.step) {
        this.pos -= this.step;
        const v = Math.max(-1, Math.min(1, this.acc / this.cnt));
        this.acc = 0; this.cnt = 0;
        this.sq += v * v;
        this.buf[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        if (this.n === this.buf.length) {
          const pcm = this.buf.buffer;
          this.port.postMessage({ pcm, rms: Math.sqrt(this.sq / this.n) }, [pcm]);
          this.buf = new Int16Array(${MIC_RATE / 10}); this.n = 0; this.sq = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("puff-mic", PuffMic);
`;

export type Mic = { stop: () => void };

type MicOptions = {
  /** The microphone picked in Settings, if any. */
  deviceId?: string;
  /** Echo and noise filters. They help speech, but take a long hummed note for noise. */
  filters: boolean;
};

/** Opens the microphone for live voice: each 100 ms chunk as base64 PCM, and its loudness. See openPcm. */
export const openMic = (onChunk: (b64: string, rms: number) => void, deviceId?: string): Promise<Mic> =>
  openPcm((pcm, rms) => onChunk(toBase64(new Uint8Array(pcm)), rms), { deviceId, filters: true });

/**
 * Opens the microphone. Call it only from a user's press.
 *
 * @param onPcm - gets each 100 ms chunk as 16-bit PCM at MIC_RATE, and its loudness from 0 to 1
 * @throws when the microphone is refused or the browser lacks AudioWorklet; nothing stays open then
 */
export async function openPcm(onPcm: (pcm: ArrayBuffer, rms: number) => void, { deviceId, filters }: MicOptions): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: filters, noiseSuppression: filters, channelCount: 1 },
  });
  const ctx = new AudioContext();
  const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
  try {
    // A context made after an await may start suspended; the press that opened the mic allows resuming it.
    await ctx.resume();
    await ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(ctx, "puff-mic");
    node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => onPcm(e.data.pcm, e.data.rms);
    ctx.createMediaStreamSource(stream).connect(node);
    // Nothing is heard: the node only reads. Some browsers run a worklet only when it is connected to the output.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute).connect(ctx.destination);
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    throw e;
  } finally {
    URL.revokeObjectURL(url);
  }
  let open = true;
  return {
    stop() {
      if (!open) return;
      open = false;
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}

export type Speaker = {
  play: (b64: string) => void;
  /** Stops at once and drops what is queued, for when the user talks over Puff. */
  clear: () => void;
  close: () => void;
  readonly busy: boolean;
};

/** Plays Puff's 24 kHz PCM chunks one after another, without gaps. Open it in the press handler, before any await. */
export function openSpeaker(onIdle: () => void): Speaker {
  const ctx = new AudioContext();
  void ctx.resume().catch(() => {});
  const playing = new Set<AudioBufferSourceNode>();
  let at = 0;
  return {
    play(b64) {
      const samples = pcmToFloat(b64);
      if (!samples.length || ctx.state === "closed") return;
      const buf = ctx.createBuffer(1, samples.length, SPEAKER_RATE);
      buf.copyToChannel(samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      at = Math.max(at, ctx.currentTime + 0.02);
      src.start(at);
      at += buf.duration;
      playing.add(src);
      src.onended = () => {
        playing.delete(src);
        if (!playing.size) onIdle();
      };
    },
    clear() {
      for (const src of playing) {
        src.onended = null;
        try {
          src.stop();
        } catch {
          // Already stopped.
        }
      }
      playing.clear();
      at = 0;
    },
    close() {
      this.clear();
      void ctx.close();
    },
    get busy() {
      return playing.size > 0;
    },
  };
}
