import { whoIs } from "../../../../features/auth/identity.ts";
import { searchesLeft } from "../../../../shared/lib/server.ts";

/** How many new searches this person has today, for Settings. Asking uses none. */
export async function GET(req: Request) {
  return Response.json(await searchesLeft(await whoIs(req)), { headers: { "Cache-Control": "no-store" } });
}
