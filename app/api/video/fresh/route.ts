import { badKey, personal } from "../../../../features/auth/personal.ts";
import { whoIs } from "../../../../features/auth/identity.ts";
import { limitMessage, linkFetch } from "../../../../features/player/lib/links.ts";
import { YouTubeError, parseVideos } from "../../../../features/player/lib/youtube.ts";
import { BATCH, gone } from "../../../../features/plist/fresh.ts";

const headers = { "Cache-Control": "no-store" };

/**
 * The current details of up to 50 saved songs, for 1 YouTube unit. A song YouTube no longer has comes back without a
 * title, so that the app forgets the old one (features/plist/fresh.ts).
 */
export async function GET(req: Request) {
  const yt = personal(req, "youtube");
  if (yt === false) return badKey();
  const ids = [...new Set((new URL(req.url).searchParams.get("ids") ?? "").split(","))];
  if (ids.length > BATCH || !ids.every((id) => /^[\w-]{11}$/.test(id)))
    return Response.json({ error: "bad_ids", message: "Those are not video ids." }, { status: 400, headers });
  try {
    const who = yt ? null : await whoIs(req);
    const json = await linkFetch<Parameters<typeof parseVideos>[0]>(
      "videos",
      { part: "snippet,status", id: ids.join(","), maxResults: String(BATCH) },
      who,
      yt,
      "fresh",
    );
    // An answer of another shape must not make the app forget its songs.
    if (!Array.isArray(json.items)) throw new Error("No items");
    const checked = Date.now();
    const found = new Map(parseVideos(json).map((t) => [t.id, { ...t, checked }]));
    return Response.json({ results: ids.map((id) => found.get(id) ?? gone(id, checked)) }, { headers });
  } catch (e) {
    const limit = limitMessage(e);
    if (limit) return Response.json({ error: "cap", message: limit }, { status: 429, headers });
    const off = e instanceof YouTubeError && e.status === 503;
    return Response.json({ error: off ? "no_key" : "upstream" }, { status: off ? 503 : 502, headers });
  }
}
