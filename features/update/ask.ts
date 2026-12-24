/*
 * When the question about a new version may be a pop-up, and how long "Not now" lasts. No browser code, so it
 * can be tested. update.tsx reads the screen, updater.ts keeps the answer.
 */

/** What would be in the pop-up's way. */
export type Screen = {
  /** A YouTube player has been on screen since the app opened. YouTube forbids anything in front of it. */
  video: boolean;
  intro: boolean;
  /** Another pop-up, Settings or the question about a PC. */
  popup: boolean;
  /** The PC app's mini player. */
  mini: boolean;
  /** A voice chat, or Puff listening. */
  voice: boolean;
};

/** False: the quiet note in the player asks instead. */
export const mayAsk = ({ video, intro, popup, mini, voice }: Screen) => !(video || intro || popup || mini || voice);

/** The saved answer: which version got a "Not now", when, and how often. */
export type Answer = { version: string; at: number; times: number };

const DAY = 24 * 60 * 60 * 1000;

export function readAnswer(saved: string): Answer {
  try {
    const { version, at, times } = JSON.parse(saved) as Partial<Answer>;
    if (typeof version === "string") return { version, at: Number(at) || 0, times: Number(times) || 1 };
  } catch {}
  // Versions up to 0.6.0 saved only the version. It counts as one "Not now" from long ago.
  return { version: saved, at: 0, times: saved ? 1 : 0 };
}

/** The version not to ask about in this run of the app, or "". It is asked about once more, a day later at the earliest. */
export const hidden = ({ version, at, times }: Answer, now: number) => (times > 1 || now - at < DAY ? version : "");
