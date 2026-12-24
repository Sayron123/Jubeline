/** ACRCloud's Identification API, for humming. Server only: https://docs.acrcloud.com/reference/identification-api */
import type { HumSong, Match } from "./types.ts";

const PATH = "/v1/identify";
const HOST = /^([a-z0-9-]+\.)+acrcloud\.(com|cn)$/;
const SHOWN = 5;

export type Acr = { host: string; key: string; secret: string };

/** The owner's ACRCloud settings, or null while one is missing or the host is not ACRCloud's. */
export function acrConfig(env: Record<string, string | undefined> = process.env): Acr | null {
  const host = (env.ACRCLOUD_HOST ?? "").trim().toLowerCase().replace(/^https:\/\//, "").replace(/\/$/, "");
  const key = (env.ACRCLOUD_ACCESS_KEY ?? "").trim();
  const secret = (env.ACRCLOUD_ACCESS_SECRET ?? "").trim();
  return HOST.test(host) && key && secret ? { host, key, secret } : null;
}

/** Base64 HMAC-SHA1 of the six lines ACRCloud asks for. */
export async function sign(acr: Pick<Acr, "key" | "secret">, timestamp: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(acr.secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const lines = ["POST", PATH, acr.key, "audio", "1", timestamp].join("\n");
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(lines)))));
}

export async function identifyRequest(acr: Acr, wav: Uint8Array<ArrayBuffer>, now = Date.now()) {
  const timestamp = String(Math.floor(now / 1000));
  const body = new FormData();
  body.set("sample", new Blob([wav], { type: "audio/wav" }), "hum.wav");
  body.set("sample_bytes", String(wav.length));
  body.set("access_key", acr.key);
  body.set("data_type", "audio");
  body.set("signature_version", "1");
  body.set("signature", await sign(acr, timestamp));
  body.set("timestamp", timestamp);
  return { url: `https://${acr.host}${PATH}`, body };
}

/** Reads a stream of bytes, or null when it is longer than `max`. It never holds more than that in memory. */
export async function readUpTo(body: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  if (body)
    for await (const part of body) {
      size += part.length;
      if (size > max) return null;
      parts.push(part);
    }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) (out.set(part, at), (at += part.length));
  return out;
}

const obj = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>;

/** One line of plain text. Control and direction characters could make a title look like something else. */
function words(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const clean = v.slice(0, max * 4).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
  return [...clean].slice(0, max).join("").trim();
}

/** The docs show scores as text from 0 to 1. Other results use 0 to 100, so both are read. */
function scoreOf(v: unknown): number {
  const n = typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(1, n > 1 ? n / 100 : n);
}

/** Our own steps: ACRCloud does not say what its score means. */
const matchOf = (score: number): Match => (score >= 0.8 ? "strong" : score >= 0.6 ? "good" : "maybe");

function songOf(raw: unknown): (HumSong & { score: number }) | null {
  const item = obj(raw);
  const title = words(item.title, 150);
  if (!title) return null;
  const artists = Array.isArray(item.artists) ? item.artists.slice(0, 5) : [];
  const artist = words(artists.map((a) => words(obj(a).name, 80)).filter(Boolean).join(", "), 120);
  const yt = obj(item.external_metadata).youtube;
  const vid = obj(Array.isArray(yt) ? yt[0] : yt).vid;
  const score = scoreOf(item.score);
  return { title, artist, match: matchOf(score), ...(typeof vid === "string" && /^[\w-]{11}$/.test(vid) ? { video: vid } : {}), score };
}

export type Answer = { songs: HumSong[] } | { failed: "quiet" | "limit" | "busy" | "error"; code: number };

/** Turns ACRCloud's answer into at most five songs, best first. Nothing of the raw answer goes further. */
export function readAnswer(json: unknown): Answer {
  const raw = obj(obj(json).status).code;
  const code = typeof raw === "number" && Number.isInteger(raw) ? raw : -1;
  if (code === 1001) return { songs: [] };
  if (code === 2004) return { failed: "quiet", code };
  if (code === 3003) return { failed: "limit", code };
  if (code === 3015) return { failed: "busy", code };
  if (code !== 0) return { failed: "error", code };

  const humming = obj(obj(json).metadata).humming;
  const found = (Array.isArray(humming) ? humming.slice(0, 50) : []).map(songOf).filter((s) => s !== null);
  const seen = new Set<string>();
  const songs: HumSong[] = [];
  for (const { score: _, ...song } of found.sort((a, b) => b.score - a.score)) {
    const name = `${song.title}\n${song.artist}`.toLowerCase();
    if (seen.has(name) || (song.video && seen.has(song.video))) continue;
    seen.add(name);
    if (song.video) seen.add(song.video);
    songs.push(song);
    if (songs.length === SHOWN) break;
  }
  return { songs };
}
