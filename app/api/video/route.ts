import { whoIs } from "../../../features/auth/identity.ts";
import { limitMessage, linkFetch } from "../../../features/player/lib/links.ts";
import { YouTubeError, parseVideoId, parseVideos } from "../../../features/player/lib/youtube.ts";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const id = parseVideoId(new URL(req.url).searchParams.get("v") ?? "");
  if (!id)
    return Response.json(
      { error: "bad_video", message: "That is not a video link." },
      { status: 400, headers: NO_STORE },
    );

  try {
    const who = await whoIs(req);
    const json = await linkFetch<Parameters<typeof parseVideos>[0]>("videos", { part: "snippet", id }, who);
    const results = parseVideos(json);
    if (results.length === 0)
      return Response.json({ error: "missing", message: "Video not found." }, { status: 404, headers: NO_STORE });
    return Response.json({ results }, { headers: NO_STORE });
  } catch (e) {
    const limit = limitMessage(e);
    if (limit) return Response.json({ error: "cap", message: limit }, { status: 429, headers: NO_STORE });
    if (e instanceof YouTubeError && e.status === 503) {
      return Response.json(
        { error: "no_key", message: "Search is not set up yet." },
        { status: 503, headers: NO_STORE },
      );
    }
    return Response.json(
      { error: "upstream", message: "Could not load the video." },
      { status: 502, headers: NO_STORE },
    );
  }
}
