/** Humming recordings: mono 16-bit WAV at 16 kHz, so every browser sends the same format. */
export const WAV_RATE = 16_000;
const HEAD = 44;

/** What the app records at most, in seconds. The server allows one more. */
export const MAX_SECONDS = 12;
export const MIN_SECONDS = 3;
export const MAX_WAV_BYTES = HEAD + (MAX_SECONDS + 1) * WAV_RATE * 2;

const TAGS = [
  [0, "RIFF"],
  [8, "WAVE"],
  [12, "fmt "],
  [36, "data"],
] as const;

export function toWav(parts: Int16Array[]): Uint8Array<ArrayBuffer> {
  const samples = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(HEAD + samples * 2);
  const v = new DataView(out.buffer);
  for (const [at, tag] of TAGS) for (let i = 0; i < 4; i++) out[at + i] = tag.charCodeAt(i);
  v.setUint32(4, out.length - 8, true);
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, WAV_RATE, true);
  v.setUint32(28, WAV_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  v.setUint32(40, samples * 2, true);
  let at = HEAD;
  for (const part of parts) for (const s of part) (v.setInt16(at, s, true), (at += 2));
  return out;
}

/** Below this peak (about -54 dB) a recording holds nothing to recognize. */
const SILENT = 64;

/**
 * Checks a recording that came over the network. Only the exact format of `toWav` passes.
 *
 * @returns "bad" for anything else or a wrong length, "silent" when there is no sound in it
 */
export function checkWav(bytes: Uint8Array): "ok" | "bad" | "silent" {
  const sound = bytes.length - HEAD;
  if (sound < (MIN_SECONDS - 1) * WAV_RATE * 2 || bytes.length > MAX_WAV_BYTES || sound % 2) return "bad";
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const right =
    TAGS.every(([at, tag]) => [...tag].every((c, i) => bytes[at + i] === c.charCodeAt(0))) &&
    v.getUint32(16, true) === 16 &&
    v.getUint16(20, true) === 1 &&
    v.getUint16(22, true) === 1 &&
    v.getUint32(24, true) === WAV_RATE &&
    v.getUint16(34, true) === 16 &&
    v.getUint32(40, true) === sound;
  if (!right) return "bad";
  for (let at = HEAD; at < bytes.length; at += 2) if (Math.abs(v.getInt16(at, true)) >= SILENT) return "ok";
  return "silent";
}
