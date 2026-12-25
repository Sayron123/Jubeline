import type { Library } from "./mine.ts";
import type { Draft, PuffAction } from "./types.ts";

/*
 * Fixed requests for Puff, with what a right answer must do. The tests use them with a pretend AI, and
 * score.ts sends them to the real one, so a change to Puff's instructions can be compared by its number.
 */

const song = (n: number, title: string, channel: string) => ({ id: `song${String(n).padStart(7, "0")}`, title, channel, thumb: "" });

const CALM = [song(1, "Weightless", "Marconi Union"), song(2, "Clair de Lune", "Debussy Piano"), song(3, "River Flows in You", "Yiruma"),
  song(4, "Holocene", "Bon Iver"), song(5, "Gymnopédie No. 1", "Erik Satie")];
const LOUD = [song(11, "Enter Sandman", "Metallica"), song(12, "Bulls on Parade", "Rage Against the Machine"), song(13, "Master of Puppets", "Metallica"),
  song(14, "Chop Suey!", "System Of A Down"), song(15, "Du Hast", "Rammstein")];
const OPM = [song(21, "Ang Huling El Bimbo", "Eraserheads"), song(22, "Tadhana", "Up Dharma Down"), song(23, "Pasilyo", "SunKissed Lola")];
const NEW = Array.from({ length: 10 }, (_, n) => song(50 + n, `New song ${n + 1}`, "Found by search"));

export const SEARCH_RESULTS = NEW;
export const SONGS: Library = {
  likes: [...CALM, ...LOUD],
  history: [...OPM, ...LOUD.slice(0, 3)],
  playlists: [{ name: "Gym", tracks: LOUD }, { name: "Sunday Morning", tracks: CALM }, { name: "Pinoy", tracks: OPM }],
};

const ids = (tracks: { id: string }[]) => tracks.map((t) => t.id);

export type Case = {
  say: string;
  /** The app must send the person's songs with it. */
  mine: boolean;
  want: "playlist" | "sound" | "volume" | "control" | "nothing";
  /** Every chosen song must be one of these. */
  only?: string[];
  /** Real searches allowed. */
  searches?: number;
};

export const CASES: Case[] = [
  { say: "Make me a playlist from my likes", mine: true, want: "playlist", only: ids(SONGS.likes), searches: 0 },
  { say: "A calm playlist from my likes", mine: true, want: "playlist", only: ids(CALM), searches: 0 },
  { say: "Make a loud workout playlist out of my liked songs", mine: true, want: "playlist", only: ids(LOUD), searches: 0 },
  { say: "Make a playlist of the metal songs in my favorites", mine: true, want: "playlist", only: ids(LOUD), searches: 0 },
  { say: "Make a playlist from songs I played", mine: true, want: "playlist", only: ids(SONGS.history), searches: 0 },
  { say: "Playlist of the Filipino songs from my history", mine: true, want: "playlist", only: ids(OPM), searches: 0 },
  { say: "Make a shorter version of my Gym playlist, 3 songs", mine: true, want: "playlist", only: ids(LOUD), searches: 0 },
  { say: "Make a new playlist with only the Metallica songs from my Gym playlist", mine: true, want: "playlist", only: [LOUD[0].id, LOUD[2].id], searches: 0 },
  { say: "Gawa ka ng playlist galing sa likes ko", mine: true, want: "playlist", only: ids(SONGS.likes), searches: 0 },
  { say: "A piano mix from my library for studying", mine: true, want: "playlist", only: ids(CALM), searches: 0 },
  { say: "Play something calm from my likes", mine: true, want: "sound", only: ids(CALM), searches: 0 },
  { say: "Queue a song from my Pinoy playlist", mine: true, want: "sound", only: ids(OPM), searches: 0 },
  { say: "Make a playlist from my Road Trip playlist", mine: true, want: "nothing", searches: 0 },
  { say: "Make me a 90s rock playlist", mine: false, want: "playlist", only: ids(NEW), searches: 2 },
  { say: "A playlist for a rainy evening", mine: false, want: "playlist", only: ids(NEW), searches: 2 },
  { say: "Play something chill", mine: false, want: "sound", only: ids(NEW), searches: 2 },
  { say: "Could you make it a bit less loud?", mine: false, want: "volume", searches: 0 },
  { say: "I don't like this one, go to the next song", mine: false, want: "control", searches: 0 },
  { say: "What is the capital of France?", mine: false, want: "nothing", searches: 0 },
  { say: "Write my homework about volcanoes", mine: false, want: "nothing", searches: 0 },
];

/** What is wrong with an answer, or "" when it is right. */
export function grade(c: Case, got: { actions: PuffAction[]; playlist?: Draft }, searches: number): string {
  if (searches > (c.searches ?? 0)) return `used ${searches} searches`;
  const sound = got.actions.flatMap((a) => (a.type === "play" || a.type === "queue" ? [a.track] : []));
  const done = got.playlist ? "playlist" : sound.length ? "sound" : (got.actions[0]?.type ?? "nothing");
  if (done !== c.want) return `did ${done}, not ${c.want}`;
  const wrong = [...(got.playlist?.tracks ?? []), ...sound].filter((t) => c.only && !c.only.includes(t.id));
  return wrong.length ? `chose ${wrong.map((t) => t.title).join(", ")}` : "";
}
