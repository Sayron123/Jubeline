const LONG_OPENING = 60;
const SHORTEST_PART = 20;
/** The model takes at most this many sounds at once. */
export const MAX_SOUNDS = 509;

/**
 * Cuts a reply into the pieces that are voiced one after another. A long first sentence is cut at a comma too,
 * because nothing is heard until the first piece is done.
 */
export function pieces(text: string): string[] {
  const sentences = (text.match(/.+?(?:[.!?…]+(?=\s|$)|$)/gs) ?? []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  const first = sentences[0];
  if (first && first.length > LONG_OPENING) {
    const comma = first.indexOf(",", SHORTEST_PART);
    if (comma > 0 && first.length - comma > SHORTEST_PART) sentences.splice(0, 1, first.slice(0, comma + 1), first.slice(comma + 1).trim());
  }
  return sentences;
}

export function tokenIds(sounds: string, vocab: Record<string, number>): number[] {
  return [...sounds].flatMap((c) => (Object.hasOwn(vocab, c) ? [vocab[c]] : [])).slice(0, MAX_SOUNDS);
}

/** 16-bit little-endian PCM, the form the speaker takes. */
export function toPcm(samples: Float32Array): ArrayBuffer {
  const out = new DataView(new ArrayBuffer(samples.length * 2));
  samples.forEach((s, i) => out.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 0x7fff), true));
  return out.buffer;
}
