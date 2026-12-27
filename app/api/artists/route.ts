import { whoIs, type Who } from "../../../features/auth/identity.ts";
import { ASK, isChannel, newestOf, parseChannels, type Channels, type News, type Videos } from "../../../features/follow/news.ts";
import { limitMessage, linkFetch } from "../../../features/player/lib/links.ts";
import { YouTubeError, parsePlaylistItems } from "../../../features/player/lib/youtube.ts";
import { OTHER } from "../../../features/start/kinds.ts";
import { artistCache } from "../../../shared/lib/server.ts";

const headers = { "Cache-Control": "no-store" };

/**
 * The newest videos of up to 10 artists. Answers are shared by everybody for 6 hours. Without one, YouTube is asked
 * once about all the channels, and twice for each: its last 50 uploads, and which of them can play here.
 * Artists that could not be loaded are left out, so that the others still show.
 */
export async function GET(req: Request) {
  const ids = [...new Set((new URL(req.url).searchParams.get("ids") ?? "").split(","))];
  if (ids.length > ASK || !ids.every(isChannel))
    return Response.json({ error: "bad_ids", message: "Those are not channel ids." }, { status: 400, headers });

  const saved = await Promise.all(ids.map((id) => artistCache.get(id)));
  const results = saved.filter((n): n is News => !!n);
  const ask = ids.filter((_, i) => !saved[i]);
  if (!ask.length) return Response.json({ results }, { headers });

  let problem: unknown = null;
  try {
    const who = await whoIs(req);
    const json = await linkFetch<Channels>("channels", { part: "snippet,contentDetails", id: ask.join(","), maxResults: String(ASK) }, who, "artists");
    const channels = parseChannels(json);
    const loaded = await Promise.all(
      ask.map(async (id) => {
        try {
          const channel = channels.get(id);
          const checked = Date.now();
          const videos = channel?.uploads ? await uploads(channel.uploads, who, checked, OTHER.has(id)) : [];
          const news: News = { artist: channel?.artist ?? { id, name: "", thumb: "" }, videos, checked };
          await artistCache.set(id, news);
          return news;
        } catch (e) {
          problem = e;
          return null;
        }
      }),
    );
    results.push(...loaded.filter((n) => n !== null));
  } catch (e) {
    problem = e;
  }
  const limit = limitMessage(problem);
  if (results.length) return Response.json({ results, ...(limit && { message: limit }) }, { headers });
  if (limit) return Response.json({ error: "cap", message: limit }, { status: 429, headers });
  const off = problem instanceof YouTubeError && problem.status === 503;
  return Response.json({ error: off ? "no_key" : "upstream" }, { status: off ? 503 : 502, headers });
}

async function uploads(playlistId: string, who: Who | null, checked: number, all: boolean) {
  let list: Parameters<typeof parsePlaylistItems>[0];
  try {
    list = await linkFetch("playlistItems", { part: "snippet", playlistId, maxResults: "50" }, who, "artists");
  } catch (e) {
    // A channel without uploads has no such playlist.
    if (e instanceof YouTubeError && e.status === 404) return [];
    throw e;
  }
  const ids = parsePlaylistItems(list).map((t) => t.id);
  if (!ids.length) return [];
  return newestOf(await linkFetch<Videos>("videos", { part: "snippet,status,contentDetails", id: ids.join(","), maxResults: "50" }, who, "artists"), checked, all);
}
