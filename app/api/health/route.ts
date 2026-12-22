/**
 * Whether the server runs, and which built-in keys it has. Only yes or no: a key, or part of one, must
 * never be in this public answer.
 */
export function GET() {
  const keys = { youtube: !!process.env.YOUTUBE_API_KEY, gemini: !!process.env.GEMINI_API_KEY };
  return Response.json({ ok: true, keys }, { headers: { "Cache-Control": "no-store" } });
}
