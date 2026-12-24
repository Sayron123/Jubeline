/** Hum search, Puff's voice messages and Puff's voice chat share one microphone, one at a time. */
let owner: object | null = null;

/** Takes the microphone's turn. Returns the function that gives it back, or null while something else records. */
export function claimMic(): (() => void) | null {
  if (owner) return null;
  const me = {};
  owner = me;
  return () => {
    if (owner === me) owner = null;
  };
}

export const MIC_BUSY = "The microphone is in use. Stop the other recording first.";
