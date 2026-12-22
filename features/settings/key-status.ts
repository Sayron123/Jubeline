/** Whether a key was found. Undefined while checking, null when the check failed. */
export type Found = boolean | null | undefined;

/**
 * Says which key requests use, for one provider.
 *
 * @param own - whether this device has a personal key, which always wins over the built-in one
 * @param built - whether the server has a built-in key
 */
export function keyStatus(own: Found, built: Found): string {
  if (own) return "Your key in use";
  if (own === undefined || (own === false && built === undefined)) return "Checking…";
  if (own === null || built === null) return "Couldn’t check";
  return built ? "Built-in key in use" : "No key yet";
}

/** The line above the statuses. It promises a built-in key only when the server has one. */
export function keyNote(built: { youtube: boolean; gemini: boolean } | null | undefined): string {
  if (!built) return "Your own keys are optional when Jubeline has a built-in one.";
  if (built.youtube && built.gemini) return "You don’t need an API key. Jubeline has built-in keys for YouTube and Gemini.";
  if (!built.youtube && !built.gemini) return "This server has no built-in keys. Add your own below.";
  return `This server has a built-in key for ${built.youtube ? "YouTube" : "Gemini"} only. Add your own ${built.youtube ? "Gemini" : "YouTube"} key below.`;
}
