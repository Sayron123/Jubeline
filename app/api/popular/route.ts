import { whoIs, type Who } from "../../../features/auth/identity.ts";
import { limitMessage, linkFetch } from "../../../features/player/lib/links.ts";
import { YouTubeError } from "../../../features/player/lib/youtube.ts";
import { countryOf, playable, type Chart } from "../../../features/start/popular.ts";
import { popularCache } from "../../../shared/lib/server.ts";

const headers = { "Cache-Control": "no-store" };

/**
 * YouTube's most popular music videos in the visitor's country, for 1 unit each 6 hours, shared by the whole country.
 * A country without such a list gets the one of the United States, and that is kept too, so it isn't tried each time.
 */
export async function GET(req: Request) {
  const country = countryOf(req.headers);
  const saved = await popularCache.get(country);
  if (saved) return Response.json({ results: saved }, { headers });
  try {
    const who = await whoIs(req);
    const results = playable(await chart(country, who), country, Date.now());
    await popularCache.set(country, results);
    return Response.json({ results }, { headers });
  } catch (e) {
    const limit = limitMessage(e);
    if (limit) return Response.json({ error: "cap", message: limit }, { status: 429, headers });
    const off = e instanceof YouTubeError && e.status === 503;
    return Response.json({ error: off ? "no_key" : "upstream" }, { status: off ? 503 : 502, headers });
  }
}

async function chart(country: string, who: Who | null): Promise<Chart> {
  try {
    return await linkFetch<Chart>(
      "videos",
      { part: "snippet,status,contentDetails", chart: "mostPopular", videoCategoryId: "10", regionCode: country, maxResults: "50" },
      who,
    );
  } catch (e) {
    const noList = e instanceof YouTubeError && (e.status === 400 || e.status === 404);
    if (noList && country !== "US") return chart("US", who);
    throw e;
  }
}
