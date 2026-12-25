import { whoIs } from "../../../features/auth/identity.ts";
import { searchTracks, usedUp } from "../../../features/player/lib/search.ts";
import { leftToday } from "../../../shared/lib/server.ts";

const OK_HEADERS = { "Cache-Control": "private, max-age=300" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const who = await whoIs(req);
  const r = await searchTracks(q, who);

  if (r.ok) {
    return Response.json(
      { results: r.results, cached: r.cached, remaining: await leftToday("search", who) },
      { headers: OK_HEADERS },
    );
  }
  switch (r.reason) {
    case "bad_query":
      return Response.json(
        { error: "bad_query", message: "Type 2 to 100 characters." },
        { status: 400, headers: NO_STORE },
      );
    case "cap":
    case "user_cap":
      return Response.json(
        { error: r.reason, message: usedUp(r.reason, who), remaining: 0 },
        { status: 429, headers: NO_STORE },
      );
    case "no_key":
      return Response.json(
        { error: "no_key", message: "Search is not set up yet." },
        { status: 503, headers: NO_STORE },
      );
    default:
      return Response.json(
        { error: "upstream", message: "Search failed. Try again." },
        { status: 502, headers: NO_STORE },
      );
  }
}
