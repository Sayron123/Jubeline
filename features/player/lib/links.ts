import type { Who } from "../../auth/identity.ts";
import { linkCap, personCap } from "../../../shared/lib/server.ts";
import { YouTubeError, ytFetch } from "./youtube.ts";

/** A Jubeline limit for pasted links was reached. The message is shown to the person. */
export class LinkLimitError extends Error {}

/**
 * One YouTube request for a pasted link, or to look at saved songs again (`fresh`, which has a limit per person of its own).
 * YouTube charges 1 unit per request, so a playlist pays for each page.
 * Failed requests count too, because YouTube also charges for those. A personal key skips our limits.
 * @throws LinkLimitError before asking YouTube, when the person or the whole app has no units left today
 */
export async function linkFetch<T>(
  path: "playlistItems" | "videos",
  params: Record<string, string>,
  who: Who | null,
  own: string | null,
  kind: "links" | "fresh" = "links",
): Promise<T> {
  // The person's limit comes first, so someone who is over it can't use up everyone's units.
  if (!own && who && !(await personCap(kind, who).take()))
    throw new LinkLimitError(
      who.kind === "guest"
        ? "You used your YouTube links for today. Sign in for more, or try again after midnight Pacific time."
        : "You used your YouTube links for today. They come back at midnight Pacific time.",
    );
  if (!own && !(await linkCap.take()))
    throw new LinkLimitError("YouTube links are off until midnight Pacific time. Songs you saved still play.");
  return ytFetch<T>(path, params, own);
}

/** What to tell the person when a limit stopped the request, ours or YouTube's. Null for any other error. */
export function limitMessage(e: unknown): string | null {
  if (e instanceof LinkLimitError) return e.message;
  return e instanceof YouTubeError && e.quota ? "YouTube limit reached for today." : null;
}
