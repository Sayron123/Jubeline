import { NextResponse } from "next/server";
import { listCache } from "@/lib/server";
import type { Track } from "@/lib/types";
import { YouTubeError, parsePlaylistId, parsePlaylistItems, ytFetch } from "@/lib/youtube";

const MAX_PAGES = 4; // 200 tracks, 1 quota unit per page (not the search bucket)
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const id = parsePlaylistId(new URL(req.url).searchParams.get("list") ?? "");
  if (!id) return NextResponse.json({ error: "bad_list", message: "That is not a playlist link." }, { status: 400, headers: NO_STORE });

  const hit = await listCache.get(id);
  if (hit) return NextResponse.json({ results: hit, cached: true });

  try {
    const tracks: Track[] = [];
    let pageToken = "";
    for (let page = 0; page < MAX_PAGES; page++) {
      const json = await ytFetch<Parameters<typeof parsePlaylistItems>[0] & { nextPageToken?: string }>("playlistItems", {
        part: "snippet",
        maxResults: "50",
        playlistId: id,
        ...(pageToken ? { pageToken } : {}),
      });
      tracks.push(...parsePlaylistItems(json));
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    await listCache.set(id, tracks);
    return NextResponse.json({ results: tracks, cached: false });
  } catch (e) {
    if (e instanceof YouTubeError) {
      if (e.status === 503) return NextResponse.json({ error: "no_key", message: "Search is not set up yet." }, { status: 503, headers: NO_STORE });
      if (e.status === 404 || e.status === 403) {
        return NextResponse.json(
          { error: e.quota ? "cap" : "private", message: e.quota ? "YouTube limit reached for today." : "That playlist is private or missing." },
          { status: e.quota ? 429 : 404, headers: NO_STORE },
        );
      }
    }
    return NextResponse.json({ error: "upstream", message: "Could not load the playlist." }, { status: 502, headers: NO_STORE });
  }
}
