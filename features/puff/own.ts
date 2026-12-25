import type { Kind } from "../auth/keys.ts";
import type { Cfg } from "../settings/cfg.ts";
import { parseTrack } from "../remote/protocol.ts";
import { AUDIO_MIMES, CUT_OFF, SYSTEM, describe, readContext } from "./ai.ts";
import { aboutMine, type Library } from "./mine.ts";
import { parseBasic, type BasicIntent } from "./basic.ts";
import { PuffError, caller, isJson, ownError, type Net, type Post } from "./own-call.ts";
import { FORMATS, type ToolResult } from "./own-formats.ts";
import { serviceOf, voiceOff, type Choice, type Service } from "./services.ts";
import { str, summarize, toolbox, type SearchResult } from "./tools.ts";
import type { PuffContext, PuffResponse, RestReason } from "./types.ts";

type Found = SearchResult & { message?: string };

export type OwnDeps = Net & {
  readKey: (kind: Kind) => Promise<string>;
  search: (query: string) => Promise<Found>;
  /** The person's own songs, when the message is about them. */
  mine?: Library;
  /** Turns a recording into text on our server with Gemini. It gets the recording only, never the person's other keys. */
  gemini: (recording: Blob) => Promise<PuffResponse>;
};
type Settings = Choice & Pick<Cfg, "tone" | "lang">;

const MAX_ROUNDS = 5;
const REPLY_MAX = 1200;

const answer = (reply: string, rest: Partial<PuffResponse> = {}): PuffResponse => ({
  reply: reply.slice(0, REPLY_MAX),
  mode: "ai",
  actions: [],
  aiRemaining: null,
  ...rest,
});

async function open(service: Service, deps: OwnDeps): Promise<Post> {
  return caller(service, await deps.readKey(service.key).catch(() => ""), deps);
}

/** Reads what /api/search answered. Its daily limits come back as reasons that Puff's tools understand. */
export async function readSearch(get: () => Promise<Response>): Promise<Found> {
  try {
    const data: unknown = await (await get()).json();
    if (!isJson(data)) return { ok: false, reason: "upstream" };
    if (Array.isArray(data.results))
      return { ok: true, results: data.results.flatMap((raw) => parseTrack(raw) ?? []), cached: data.cached === true };
    return { ok: false, reason: str(data.error, 20) || "upstream", message: str(data.message, 200) };
  } catch {
    return { ok: false, reason: "upstream" };
  }
}

async function runBasic(basic: BasicIntent, deps: OwnDeps): Promise<PuffResponse> {
  if (basic.type === "control")
    return answer(basic.reply, { mode: "basic", actions: [{ type: "control", command: basic.command }] });
  if (basic.type === "volume")
    return answer(basic.reply, { mode: "basic", actions: [{ type: "volume", set: basic.set, delta: basic.delta }] });
  const found = await deps.search(basic.query);
  if (!found.ok) return answer(found.message || "Search failed. Try again.", { mode: "basic" });
  const track = found.results[0];
  if (!track) return answer("No songs found.", { mode: "basic" });
  return basic.mode === "now"
    ? answer(`Playing ${track.title}`, { actions: [{ type: "play", track }] })
    : answer(`Queued ${track.title}`, { actions: [{ type: "queue", track, position: "end" }] });
}

/** @returns the answer, or null when the model refused the tools before anything was done */
async function runTools(
  service: Service,
  post: Post,
  system: string,
  request: string,
  deps: OwnDeps,
): Promise<PuffResponse | null> {
  const format = FORMATS[service.format];
  const history: unknown[] = [{ role: "user", content: request }];
  const tools = toolbox(deps.search, deps.mine);
  let text = "";
  let instead = "";

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    let turn;
    try {
      turn = format.read(await post(format.path, format.body({ model: service.model, system, history, tools: true })));
      if (!turn) throw ownError(service, "busy");
    } catch (e) {
      const { actions, playlist } = tools.result();
      if (e instanceof PuffError && (actions.length || playlist)) break;
      if (round === 1 && e instanceof PuffError && e.why === "tools") return null;
      throw e;
    }
    if (turn.end !== "done") {
      instead = turn.end === "cut" ? CUT_OFF : `${service.name} declined to answer that. Try asking in another way.`;
      break;
    }
    text = turn.text;
    if (!turn.calls.length) break;

    text = "";
    const results: ToolResult[] = [];
    for (const { id, name, args } of turn.calls) {
      const searchedTooLate = round === MAX_ROUNDS && name === "search_song";
      if (searchedTooLate) continue;
      results.push({ id, result: args ? await tools.handle(name, args) : { error: "The arguments were not valid JSON." } });
    }
    history.push(...turn.keep, ...format.results(results));
  }

  const { actions, playlist, searchNote } = tools.result();
  const nothingDone = !actions.length && !playlist;
  return answer(text || (nothingDone && instead) || summarize(actions, playlist, searchNote), {
    actions,
    ...(playlist && { playlist }),
  });
}

const ONE_COMMAND =
  "You are Puff, a music player assistant. To control playback reply ONLY with one command: play <song>, queue <song>, next, pause, resume, previous, volume <0-100>, shuffle, repeat. Otherwise answer in one or two short sentences.";

async function runOneCommand(
  service: Service,
  post: Post,
  style: string,
  request: string,
  deps: OwnDeps,
): Promise<PuffResponse> {
  const format = FORMATS[service.format];
  const history = [{ role: "user", content: request }];
  const body = format.body({ model: service.model, system: ONE_COMMAND + style, history, tools: false });
  const turn = format.read(await post(format.path, body));
  if (!turn) throw ownError(service, "busy");
  if (turn.end === "cut") return answer(CUT_OFF);
  if (turn.end === "refused") return answer(`${service.name} declined to answer that. Try asking in another way.`);
  const basic = parseBasic(turn.text);
  return basic ? runBasic(basic, deps) : answer(turn.text || summarize([]));
}

/**
 * Answers a request with the person's own AI service, straight from this device.
 * @throws PuffError when the service can't answer, with a message ready to show
 */
export async function askOwn(cfg: Settings, msg: string, ctx: PuffContext, deps: OwnDeps): Promise<PuffResponse> {
  const wantsPlaylist = /playlist/i.test(msg);
  // These need the tools: a plain search for "my likes" plays the wrong song.
  const needsTools = wantsPlaylist || aboutMine(msg);
  const basic = parseBasic(msg);
  if (basic && !(basic.type === "song" && needsTools)) return runBasic(basic, deps);

  const service = serviceOf(cfg);
  const post = await open(service, deps);
  const style = ` Use a ${cfg.tone} tone. Reply language: ${cfg.lang || "auto"}.`;
  const request = `${describe(readContext(ctx))}\nRequest: ${msg}`;
  const done = await runTools(service, post, SYSTEM + style, request, deps);
  if (done) return done;
  if (wantsPlaylist)
    return answer(
      `The model “${service.model}” can’t make playlists or look through your songs. It can only do simple commands, like playing one song. Choose another model in Settings.`,
    );
  return runOneCommand(service, post, style, request, deps);
}

/** @returns what the model can do, ready to show */
export async function testOwn(cfg: Choice, deps: OwnDeps): Promise<string> {
  const service = serviceOf(cfg);
  const post = await open(service, deps);
  const format = FORMATS[service.format];
  const reply = async (tools: boolean) => {
    const history = [{ role: "user", content: "Reply with OK" }];
    const body = format.body({ model: service.model, system: "This is a connection test.", history, tools });
    if (!format.read(await post(format.path, body))) throw ownError(service, "busy");
  };
  try {
    await reply(true);
    return "Connected. Playlists should work with this model.";
  } catch (e) {
    if (!(e instanceof PuffError && e.why === "tools")) throw e;
  }
  await reply(false);
  return "Connected. This model can’t make playlists, only simple commands.";
}

export type Recording = { blob: Blob; ms: number };

const RECORDING_MAX_BYTES = 2_000_000;
const RECORDING_MAX_MS = 65_000;
const HEARD_MAX = 300;
const FILE_TYPES: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp4": "m4a" };

async function hearDirect(service: Service, speechModel: string, { blob, ms }: Recording, lang: string, deps: OwnDeps) {
  const mime = blob.type.split(";")[0].trim().toLowerCase();
  if (!AUDIO_MIMES.includes(mime)) throw new PuffError(`${service.name} can’t read this kind of recording.`);
  if (blob.size > RECORDING_MAX_BYTES || ms > RECORDING_MAX_MS)
    throw new PuffError("That recording is too long. Keep it under a minute.");

  const form = new FormData();
  form.append("model", speechModel);
  form.append("response_format", "json");
  const language = lang.split("-")[0].toLowerCase();
  if (/^[a-z]{2}$/.test(language)) form.append(service.name === "OpenAI" ? "languages[]" : "language", language);
  form.append("file", new Blob([blob], { type: mime }), "voice." + (FILE_TYPES[mime] ?? mime.split("/")[1]));

  const post = await open(service, deps);
  try {
    const json = await post("/audio/transcriptions", form);
    if (!isJson(json) || typeof json.text !== "string") throw ownError(service, "busy");
    return str(json.text, HEARD_MAX);
  } catch (e) {
    if (e instanceof PuffError && ["model", "denied", "request", "tools"].includes(e.why ?? ""))
      throw new PuffError(
        `${service.name} couldn’t turn your recording into text. Check that your key can use ${speechModel}.`,
      );
    throw e;
  }
}

const GEMINI_RESTS: Record<RestReason, string> = {
  off: "is off",
  no_key: "isn’t set up here",
  cap: "has reached its limit for today",
  user_cap: "has reached your limit for today",
  limit: "is getting too many requests right now",
  error: "had a short problem",
};

/**
 * Turns a recording into text for the chosen service: OpenAI and Groq get it straight from this device, and
 * for Anthropic our server asks Gemini.
 * @returns the words, or "" when none were heard
 * @throws PuffError with the reason, ready to show
 */
export async function hearOwn(cfg: Settings, recording: Recording, deps: OwnDeps): Promise<string> {
  const service = serviceOf(cfg);
  if (service.speechModel) return hearDirect(service, service.speechModel, recording, cfg.lang, deps);
  if (service.voice === "off") throw new PuffError(voiceOff(cfg));
  const { heard, rest, reply } = await deps.gemini(recording.blob);
  if (rest) throw new PuffError(`Voice input uses Google Gemini, which ${GEMINI_RESTS[rest]}. You can still type to Puff.`);
  if (heard === undefined) throw new PuffError(reply || "I couldn’t use that recording. Try again.");
  return str(heard, HEARD_MAX);
}
