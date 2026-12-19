import { personal, badKey } from "@/features/auth/personal";
import { NextResponse } from "next/server";
import { whoIs } from "@/features/auth/identity";
import { leftToday } from "@/shared/lib/server";
import { searchTracks } from "@/features/player/lib/search";

const OK_HEADERS = { "Cache-Control": "private, max-age=300" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const yt = personal(req, "youtube");
  if (yt === false) return badKey();
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const who = yt ? null : await whoIs(req);
  const r = await searchTracks(q, who, yt);

  if (r.ok) {
    return NextResponse.json(
      { results: r.results, cached: r.cached, remaining: yt ? null : await leftToday("search", who) },
      { headers: yt ? NO_STORE : OK_HEADERS },
    );
  }
  switch (r.reason) {
    case "bad_query":
      return NextResponse.json(
        { error: "bad_query", message: "Type 2 to 100 characters." },
        { status: 400, headers: NO_STORE },
      );
    case "cap":
      return NextResponse.json(
        { error: "cap", message: "Search is off until reset (midnight Pacific time).", remaining: 0 },
        { status: 429, headers: NO_STORE },
      );
    case "user_cap":
      return NextResponse.json(
        {
          error: "user_cap",
          message: "You used your searches for today. They come back at midnight Pacific time.",
          remaining: 0,
        },
        { status: 429, headers: NO_STORE },
      );
    case "no_key":
      return NextResponse.json(
        { error: "no_key", message: "Search is not set up yet." },
        { status: 503, headers: NO_STORE },
      );
    default:
      return NextResponse.json(
        { error: "upstream", message: "Search failed. Try again." },
        { status: 502, headers: NO_STORE },
      );
  }
}
