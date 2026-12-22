import { guides } from "@/app/(site)/docs/guides";

/** Built once with the site, so it never runs per request. */
export const dynamic = "force-static";

/**
 * The same guides the /docs pages show, for the pop-up in the player. The bundled apps have no copy of the
 * guides, so they fetch them here. Public and read-only: it takes no input and returns only published text.
 */
export async function GET() {
  return Response.json({ guides: await guides() }, { headers: { "Cache-Control": "public, max-age=300" } });
}
