import { NextResponse } from "next/server";
import { searchCap } from "@/lib/server";
import { searchTracks } from "@/lib/search";

const OK_HEADERS = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const r = await searchTracks(q);

  if (r.ok) {
    return NextResponse.json({ results: r.results, cached: r.cached, remaining: await searchCap.remaining() }, { headers: OK_HEADERS });
  }
  switch (r.reason) {
    case "bad_query":
      return NextResponse.json({ error: "bad_query", message: "Type 2 to 100 characters." }, { status: 400, headers: NO_STORE });
    case "cap":
      return NextResponse.json(
        { error: "cap", message: "Search is off until reset (midnight Pacific time).", remaining: 0 },
        { status: 429, headers: NO_STORE },
      );
    case "no_key":
      return NextResponse.json({ error: "no_key", message: "Search is not set up yet." }, { status: 503, headers: NO_STORE });
    default:
      return NextResponse.json({ error: "upstream", message: "Search failed. Try again." }, { status: 502, headers: NO_STORE });
  }
}
