import { NextResponse } from "next/server";
import { searchCache, searchCap } from "@/lib/server";
import { YouTubeError, parseSearch, ytFetch } from "@/lib/youtube";

const OK_HEADERS = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 100) {
    return NextResponse.json({ error: "bad_query", message: "Type 2 to 100 characters." }, { status: 400, headers: NO_STORE });
  }

  const key = q.toLowerCase();
  const hit = searchCache.get(key);
  if (hit) {
    return NextResponse.json({ results: hit, cached: true, remaining: searchCap.remaining }, { headers: OK_HEADERS });
  }

  if (!searchCap.take()) {
    return NextResponse.json(
      { error: "cap", message: "Search is off until reset (midnight Pacific time).", remaining: 0 },
      { status: 429, headers: NO_STORE },
    );
  }

  try {
    const json = await ytFetch<Parameters<typeof parseSearch>[0]>("search", {
      part: "snippet",
      type: "video",
      videoCategoryId: "10",
      videoEmbeddable: "true",
      maxResults: "10",
      q,
    });
    const results = parseSearch(json);
    searchCache.set(key, results);
    return NextResponse.json({ results, cached: false, remaining: searchCap.remaining }, { headers: OK_HEADERS });
  } catch (e) {
    if (e instanceof YouTubeError) {
      if (e.quota) {
        searchCap.lock();
        return NextResponse.json(
          { error: "cap", message: "Search is off until reset (midnight Pacific time).", remaining: 0 },
          { status: 429, headers: NO_STORE },
        );
      }
      if (e.status === 503) {
        return NextResponse.json({ error: "no_key", message: "Search is not set up yet." }, { status: 503, headers: NO_STORE });
      }
    }
    return NextResponse.json({ error: "upstream", message: "Search failed. Try again." }, { status: 502, headers: NO_STORE });
  }
}
