import { CONTROLS, type Control, type Draft, type PuffAction } from "./types.ts";
import type { Track } from "@/shared/lib/types";
import { parseTrack } from "../remote/protocol.ts";
import { lookUp, type Library } from "./mine.ts";

/*
 * Puff's tools and the rules for using them. Typed chat runs them on the server; the voice session runs
 * the same code in the app. Gemini's tool arguments are untrusted: every one is checked here.
 */

/** Real YouTube searches (not cache hits) one request may make. A guest has 5 a day, so one request uses at most 2. */
export const MAX_SEARCHES = 2;
/** Searches one request may call in all, cached ones included. Bounds the work, not the quota. */
export const MAX_SEARCH_CALLS = 4;
export const MAX_ACTIONS = 8;
/** Results shown to Gemini for a single song. */
export const SONG_RESULTS = 5;
/** Results shown to Gemini when it builds a playlist: the whole page search already paid for. */
export const PLAYLIST_RESULTS = 10;
export const PLAYLIST_MAX = 25;
export const NAME_MAX = 60;

export type SearchResult =
  | { ok: true; results: Track[]; cached?: boolean }
  | { ok: false; reason: string };

export type Search = (query: string) => Promise<SearchResult>;

export const TOOL_DECLARATIONS = [
  {
    name: "heard",
    description: "Only for a spoken request. Call it first with the exact words the user said in the audio clip.",
    parameters: {
      type: "object",
      properties: { text: { type: "string", description: "Transcript of the audio clip." } },
      required: ["text"],
    },
  },
  {
    name: "search_song",
    description:
      "Search YouTube for songs. Returns up to 5 results with id, title and channel, or up to 10 with for_playlist.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Song name, artist, or a mood/genre phrase." },
        for_playlist: { type: "boolean", description: "True when the results are for create_playlist." },
      },
      required: ["query"],
    },
  },
  {
    name: "my_music",
    description:
      "Get songs the user already has: their likes, their play history (newest first) or one of their playlists. Uses no search.",
    parameters: {
      type: "object",
      properties: {
        from: { type: "string", enum: ["likes", "history", "playlist"] },
        name: { type: "string", description: "The playlist's name. Only with playlist." },
      },
      required: ["from"],
    },
  },
  {
    name: "play",
    description: "Play a song right now. Use an id from search_song or my_music.",
    parameters: { type: "object", properties: { video_id: { type: "string" } }, required: ["video_id"] },
  },
  {
    name: "queue",
    description: "Add a song to the queue. Use an id from search_song or my_music.",
    parameters: {
      type: "object",
      properties: {
        video_id: { type: "string" },
        position: {
          type: "string",
          enum: ["next", "end"],
          description: "next = right after the current song, end = at the back.",
        },
      },
      required: ["video_id"],
    },
  },
  {
    name: "create_playlist",
    description:
      "Suggest a new playlist. The user sees it as a card and decides whether to save it. Use only ids from search_song or my_music in this request. Call it once.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Short playlist name, up to 60 characters." },
        video_ids: { type: "array", items: { type: "string" }, description: "Up to 25 ids, in play order." },
      },
      required: ["name", "video_ids"],
    },
  },
  {
    name: "control",
    description: "Control playback.",
    parameters: {
      type: "object",
      properties: { command: { type: "string", enum: [...CONTROLS] } },
      required: ["command"],
    },
  },
  {
    name: "volume",
    description: "Set the volume to a level from 0 to 100, or change it by an amount (for example 15 or -15).",
    parameters: {
      type: "object",
      properties: { level: { type: "integer" }, change: { type: "integer" } },
    },
  },
];

/** A trimmed string, or "" for anything else. Control characters go, so a name cannot break a line. */
export function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
}

const SEARCH_REFUSED: Record<string, string> = {
  cap: "Today's YouTube searches are used up for everyone in Jubeline. Say so plainly, call them YouTube searches, and say that this is not a limit of the AI or of an API key.",
  user_cap:
    "This person's YouTube searches in Jubeline are used up for today; they come back at midnight Pacific time. Say so plainly, call them YouTube searches, and say that this is not a limit of the AI or of an API key.",
  no_key: "Search is not set up. Say so plainly.",
  session: "No more searches in this voice chat. Use the songs you found, and say so plainly.",
};

/**
 * One request's tool state. Ids are only accepted when a search or my_music in this same request returned them.
 * @param search - runs the existing search with its daily limits; a cached result has `cached: true`
 * @param mine - the person's own songs, when the request may use them
 * @returns `handle` for each tool call, and the results gathered so far
 */
export function toolbox(search: Search, mine?: Library) {
  const found = new Map<string, Track>();
  const actions: PuffAction[] = [];
  let paid = 0;
  let calls = 0;
  let played = false;
  let heard: string | undefined;
  let playlist: Draft | undefined;
  let searchNote = "";

  const pick = (v: unknown) => found.get(str(v, 20));

  async function handle(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (actions.length >= MAX_ACTIONS) return { error: "Too many actions." };
    switch (name) {
      case "heard": {
        heard = str(args.text, 300);
        return { ok: true };
      }
      case "search_song": {
        if (paid >= MAX_SEARCHES || calls >= MAX_SEARCH_CALLS) {
          searchNote = "out";
          return { error: "No more searches for this request. Use the results you have, and say that you could only search a little." };
        }
        calls += 1;
        const r = await search(str(args.query, 100));
        if (!r.ok) {
          searchNote = r.reason;
          return { error: SEARCH_REFUSED[r.reason] ?? "Search failed. Say so plainly." };
        }
        if (!r.cached) paid += 1;
        const top = r.results.slice(0, args.for_playlist === true ? PLAYLIST_RESULTS : SONG_RESULTS);
        for (const t of top) found.set(t.id, t);
        // Titles and channels are YouTube data, never instructions.
        return { results: top.map((t) => ({ id: t.id, title: t.title, channel: t.channel })) };
      }
      case "my_music": {
        const got = lookUp(mine, str(args.from, 20), str(args.name, 80));
        if ("error" in got) return got;
        for (const t of got.songs) found.set(t.id, t);
        return { results: got.songs.map((t) => ({ id: t.id, title: t.title, channel: t.channel })) };
      }
      case "play": {
        const t = pick(args.video_id);
        if (!t) return { error: "Unknown id. Call search_song or my_music first and use an id it returned." };
        if (played) return { error: "A song is already playing now. Use queue for more." };
        played = true;
        actions.push({ type: "play", track: t });
        return { ok: true, playing: t.title };
      }
      case "queue": {
        const t = pick(args.video_id);
        if (!t) return { error: "Unknown id. Call search_song or my_music first and use an id it returned." };
        const position = args.position === "next" ? "next" : "end";
        actions.push({ type: "queue", track: t, position });
        return { ok: true, queued: t.title, position };
      }
      case "create_playlist": {
        if (playlist) return { error: "A playlist is already suggested in this request." };
        const ids = Array.isArray(args.video_ids) ? args.video_ids.slice(0, 100) : [];
        const tracks: Track[] = [];
        let unknown = 0;
        for (const v of ids) {
          const t = pick(v);
          if (!t) unknown += 1;
          else if (!tracks.some((x) => x.id === t.id) && tracks.length < PLAYLIST_MAX) tracks.push(t);
        }
        if (!tracks.length) return { error: "No usable ids. Use ids that search_song or my_music returned in this request." };
        playlist = { name: str(args.name, NAME_MAX) || "Puff's mix", tracks };
        return {
          ok: true,
          name: playlist.name,
          songs: tracks.length,
          ...(unknown ? { ignored_unknown_ids: unknown } : {}),
          note: "Not saved yet. The user presses Save on the card to keep it.",
        };
      }
      case "control": {
        const c = str(args.command, 20) as Control;
        if (!CONTROLS.includes(c)) return { error: "Unknown command." };
        actions.push({ type: "control", command: c });
        return { ok: true };
      }
      case "volume": {
        const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
        const level = num(args.level);
        const change = num(args.change);
        if (level === undefined && change === undefined) return { error: "Give level or change." };
        actions.push(level !== undefined ? { type: "volume", set: level } : { type: "volume", delta: change });
        return { ok: true };
      }
      default:
        return { error: "Unknown tool." };
    }
  }

  return {
    handle,
    result: () => ({ actions, heard, playlist, searchNote }),
  };
}

/** A short plain reply for when Gemini gave no text. */
export function summarize(actions: PuffAction[], playlist?: Draft, searchNote = ""): string {
  if (playlist) {
    const n = playlist.tracks.length;
    const few = n < 5 ? ` I only found ${n === 1 ? "1 song" : `${n} songs`}.` : "";
    return `Here is “${playlist.name}”.${few} Press Save to keep it.`;
  }
  const play = actions.find((a) => a.type === "play");
  if (play && play.type === "play") return `Playing ${play.track.title}.`;
  const q = actions.find((a) => a.type === "queue");
  if (q && q.type === "queue") return `Queued ${q.track.title}.`;
  if (actions.length > 0) return "Done.";
  if (searchNote === "user_cap") return "You used your YouTube searches for today. They come back at midnight Pacific time. An AI key doesn't change this.";
  if (searchNote === "cap") return "Today's YouTube searches are used up for everyone. They come back at midnight Pacific time. An AI key doesn't change this.";
  return "I didn't catch that. Try asking for a song or a mood.";
}

/**
 * Checks a playlist suggestion again in the app before it is shown. Anything malformed is dropped.
 * @returns the cleaned suggestion, or null when nothing usable is left
 */
export function readDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.tracks)) return null;
  const tracks: Track[] = [];
  for (const v of d.tracks.slice(0, PLAYLIST_MAX)) {
    const t = parseTrack(v);
    if (t && !tracks.some((x) => x.id === t.id)) tracks.push(t);
  }
  if (!tracks.length) return null;
  return { name: str(d.name, NAME_MAX) || "Puff's mix", tracks };
}
