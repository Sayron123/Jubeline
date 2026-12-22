import { validKey } from "./key-format.ts";

export function personal(req: Request, kind: "youtube" | "gemini") {
  const key = req.headers.get("x-" + kind + "-key");
  if (!key) return null;
  const scheme = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(req.url).protocol.slice(0, -1);
  if (scheme !== "https" || !validKey(key)) return false;
  return key;
}

export function badKey() {
  return Response.json(
    {
      message: "Personal keys need HTTPS and a valid key format.",
      reply: "Check your personal key and HTTPS connection.",
      actions: [],
    },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}
