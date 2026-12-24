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

/**
 * The line above the status. It promises a built-in key only when the server has one.
 *
 * @param built - whether the server has a Gemini key
 */
export function keyNote(built: Found): string {
  if (built === undefined || built === null) return "Your own AI key is optional when Jubeline has a built-in one.";
  return built
    ? "You don’t need an API key. Jubeline has a built-in Gemini key."
    : "This server has no built-in Gemini key. Add your own AI key below.";
}
