import { whoIs } from "../../../features/auth/identity.ts";
import { limitMessage, linkFetch } from "../../../features/player/lib/links.ts";
import { listCache } from "../../../shared/lib/server.ts";
import type { Track } from "@/shared/lib/types";
import { YouTubeError, parsePlaylistId, parsePlaylistItems } from "../../../features/player/lib/youtube.ts";

const MAX_PAGES = 4;
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const id = parsePlaylistId(new URL(req.url).searchParams.get("list") ?? "");
  if (!id)
    return Response.json(
      { error: "bad_list", message: "That is not a playlist link." },
      { status: 400, headers: NO_STORE },
    );

  const hit = await listCache.get(id);
  if (hit) return Response.json({ results: hit, cached: true });

  try {
    const who = await whoIs(req);
    const tracks: Track[] = [];
    let pageToken = "";
    for (let page = 0; page < MAX_PAGES; page++) {
      const json = await linkFetch<Parameters<typeof parsePlaylistItems>[0] & { nextPageToken?: string }>(
        "playlistItems",
        {
          part: "snippet",
          maxResults: "50",
          playlistId: id,
          ...(pageToken ? { pageToken } : {}),
        },
        who,
      );
      tracks.push(...parsePlaylistItems(json));
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    await listCache.set(id, tracks);
    return Response.json({ results: tracks, cached: false }, { headers: NO_STORE });
  } catch (e) {
    const limit = limitMessage(e);
    if (limit) return Response.json({ error: "cap", message: limit }, { status: 429, headers: NO_STORE });
    if (e instanceof YouTubeError) {
      if (e.status === 503)
        return Response.json(
          { error: "no_key", message: "Search is not set up yet." },
          { status: 503, headers: NO_STORE },
        );
      if (e.status === 404 || e.status === 403) {
        return Response.json(
          {
            error: "private",
            message: "That playlist is private or missing.",
          },
          { status: 404, headers: NO_STORE },
        );
      }
    }
    return Response.json(
      { error: "upstream", message: "Could not load the playlist." },
      { status: 502, headers: NO_STORE },
    );
  }
}
