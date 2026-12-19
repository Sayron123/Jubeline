import { personal, badKey } from "@/features/auth/personal";
import { NextResponse } from "next/server";
import { YouTubeError, parseVideoId, parseVideos, ytFetch } from "@/features/player/lib/youtube";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const yt = personal(req, "youtube");
  if (yt === false) return badKey();
  const id = parseVideoId(new URL(req.url).searchParams.get("v") ?? "");
  if (!id)
    return NextResponse.json(
      { error: "bad_video", message: "That is not a video link." },
      { status: 400, headers: NO_STORE },
    );

  try {
    const json = await ytFetch<Parameters<typeof parseVideos>[0]>("videos", { part: "snippet", id }, yt);
    const results = parseVideos(json);
    if (results.length === 0)
      return NextResponse.json({ error: "missing", message: "Video not found." }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ results }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof YouTubeError && e.status === 503) {
      return NextResponse.json(
        { error: "no_key", message: "Search is not set up yet." },
        { status: 503, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "upstream", message: "Could not load the video." },
      { status: 502, headers: NO_STORE },
    );
  }
}
