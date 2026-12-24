import type { HistoryItem, Like, Plist, Track } from "@/shared/lib/types";
import { plan } from "./find.ts";

export type Library = { likes: Like[]; playlists: Plist[]; history: HistoryItem[] };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/**
 * Songs from the person's likes, playlists and history that hold every typed word in the title or channel. Accents
 * and case don't matter. Nothing leaves the device. A link has no matches, as it opens by itself.
 */
export function mine(query: string, { likes, playlists, history }: Library, max = 3): Track[] {
  const q = query.trim();
  if (q.length < 2 || plan(q).kind !== "search") return [];
  const words = plain(q).split(/\s+/);
  const all = [
    ...likes.filter((l) => l.liked).map((l) => l.track),
    ...playlists.filter((p) => !p.deleted).flatMap((p) => p.tracks),
    ...history.map((h) => h.track),
  ];
  const out = new Map<string, Track>();
  for (const t of all) {
    if (out.size === max) break;
    if (out.has(t.id)) continue;
    const text = plain(`${t.title} ${t.channel}`);
    if (words.every((w) => text.includes(w))) out.set(t.id, t);
  }
  return [...out.values()];
}
