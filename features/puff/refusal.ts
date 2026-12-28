/** Why Google refused a request, as far as its answer says. */
export type Refusal = "day" | "minute" | "none" | "some" | "key";

type Detail = { reason?: unknown; violations?: { quotaId?: unknown; quotaValue?: unknown }[] };

/** @param body - Google's parsed answer. Only its fixed codes are read, so no text from it reaches a person or a log. */
export function readRefusal(status: number, body: unknown): Refusal | undefined {
  const raw = (body as { error?: { details?: unknown } } | null)?.error?.details;
  const details: Detail[] = Array.isArray(raw) ? raw.filter((d) => d && typeof d === "object") : [];
  if (status === 401 || status === 403 || details.some((d) => d.reason === "API_KEY_INVALID")) return "key";
  if (status !== 429) return undefined;
  const limits = details.flatMap((d) => (Array.isArray(d.violations) ? d.violations : []));
  if (limits.some((v) => String(v?.quotaValue) === "0")) return "none";
  const ids = limits.map((v) => String(v?.quotaId ?? ""));
  if (ids.some((id) => /PerDay/i.test(id))) return "day";
  return ids.some((id) => /PerMinute/i.test(id)) ? "minute" : "some";
}

const PROJECT = "Keys from the same Google project share one limit, so a new key there doesn't help.";

/** What to tell a person whose own Gemini key was refused. It names Google, as Jubeline's limits don't count for that key. */
export const REFUSED: Record<Refusal, string> = {
  day: `Google says your own Gemini key is used up for today. It comes back at midnight Pacific time. ${PROJECT}`,
  minute: "Google says your own Gemini key got too many requests. Wait a minute, then try again.",
  none: "Google gives your own Gemini key no requests for the AI that Puff uses. Check the key's project in Google AI Studio.",
  some: `Google says your own Gemini key reached its limit. Try again later. ${PROJECT}`,
  key: "Google doesn't accept your own Gemini key. Check it in Settings, under AI.",
};
