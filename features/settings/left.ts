import { inLocalTime } from "../../shared/lib/quota.ts";
import type { SearchesLeft } from "../../shared/lib/server.ts";

const count = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/** Checks the answer of /api/search/left. Null when it is something else, such as an error. */
export function readLeft(body: unknown): SearchesLeft | null {
  const b = body as Partial<SearchesLeft> | null;
  if (!b || !count(b.left)) return null;
  return {
    left: b.left,
    of: count(b.of) ? b.of : null,
    everyone: b.everyone === true,
    signedIn: count(b.signedIn) ? b.signedIn : null,
  };
}

/** The number, and what to know about it. */
export function leftText({ left, of, everyone, signedIn }: SearchesLeft, now = new Date()) {
  const why = everyone && of !== null ? "Everybody shares Jubeline’s searches, and today’s are nearly used up. " : "";
  const more = signedIn !== null && of !== null && signedIn > of && !everyone ? ` Sign in for up to ${signedIn} a day.` : "";
  return {
    value: of === null ? String(left) : `${left} of ${of}`,
    hint: inLocalTime(`${why}They start again at midnight Pacific time.${more}`, now),
  };
}
