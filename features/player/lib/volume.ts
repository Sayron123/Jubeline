/*
 * One volume for the Android app and the phone. No browser code, so it can be tested. ../hooks/volume.ts connects it
 * to VolumePlugin.java.
 *
 * The phone's volume is the truth, and it counts in few steps, often 15. A reading is always what the phone does at
 * that moment, with a number that goes up, so a late one is never mistaken for news. What was asked for here is shown
 * at once and kept only as long as the phone agrees. Nothing is ever sent to the phone unless somebody asked for it.
 */

/** The phone's music volume: the step it is on, its highest step, and the number of this reading. */
export type Reading = { level: number; max: number; at: number };

/** Unmute, when it is not known how loud it was, goes to this share of the volume. Quiet, so nobody is startled. */
const UNKNOWN = 0.25;

/** A step as a percentage. Only silence is 0 and only the highest step is 100. */
export function percentOf(level: number, max: number): number {
  if (level <= 0) return 0;
  return level >= max ? 100 : Math.min(99, Math.max(1, Math.round((level / max) * 100)));
}

/** The step nearest to a percentage. Only 0 is silence. */
export function stepOf(percent: number, max: number): number {
  return percent <= 0 ? 0 : Math.min(max, Math.max(1, Math.round((percent / 100) * max)));
}

/** A reading from the app, or null when it is not one. */
export function readingOf(raw: unknown): Reading | null {
  const { level, max, at } = (raw ?? {}) as Partial<Reading>;
  if (![level, max, at].every(Number.isInteger)) return null;
  return max! > 0 && level! >= 0 && level! <= max! ? { level: level!, max: max!, at: at! } : null;
}

/** @param send - puts the phone on a step and ends with a reading taken right after */
export function makeVolume(send: (step: number) => Promise<Reading | null>) {
  let now: Reading | null = null;
  /** What was last asked for here, until the phone does something else. */
  let goal: { step: number; percent: number } | null = null;
  /** The step on its way to the phone. One at a time: while dragging, only the newest goal goes next. */
  let sent: number | null = null;
  /** The phone turned the last step down, so a new one is only shown once the phone has done it. */
  let doubt = false;
  /** The step before muting. */
  let before: number | null = null;
  const fans = new Set<() => void>();
  const tell = () => fans.forEach((fan) => fan());

  /** The goal, while it is what the phone does or is about to do. */
  const held = () => (now && goal && (goal.step === now.level || (sent !== null && !doubt)) ? goal : null);
  const get = () => (now ? (held()?.percent ?? percentOf(now.level, now.max)) : null);
  const step = () => held()?.step ?? now?.level ?? 0;

  function hear(next: Reading | null) {
    if (!next || (now && next.at <= now.at)) return;
    // Not our own step coming back: a side button, the phone's volume panel, headphones. That wins.
    if (now && next.level !== now.level && next.level !== sent) {
      goal = null;
      doubt = false;
    }
    now = next;
    settle();
  }

  /** The answer to the step that was sent. */
  function land(answer: Reading | null) {
    const asked = sent;
    sent = null;
    if (now && answer) {
      // Older than what is known, and different: someone changed the volume right after us.
      if (answer.at < now.at && answer.level !== now.level) goal = null;
      if (answer.at > now.at) now = answer;
    }
    doubt = answer?.level !== asked;
    if (doubt && goal?.step === asked) goal = null;
    settle();
  }

  /** Sends the newest goal if the phone is not there yet. */
  function settle() {
    if (sent === null && now) {
      if (now.level > 0 && goal?.step !== 0) before = null;
      if (goal && goal.step !== now.level) {
        sent = goal.step;
        send(sent).then(land, () => land(null));
      }
    }
    tell();
  }

  function go(to: number, percent?: number) {
    if (!now) return;
    goal = { step: to, percent: percent ?? percentOf(to, now.max) };
    settle();
  }

  function set(percent: number) {
    if (!now || !Number.isFinite(percent)) return;
    const to = Math.min(100, Math.max(0, Math.round(percent)));
    go(stepOf(to, now.max), to);
  }

  return {
    /** What to show, 0 to 100. Null until the phone has said how loud it is. */
    get,
    /** Takes a reading from the phone. */
    hear,
    set,
    /** Louder or quieter by an amount. Always at least one step, or keys would do nothing on a phone with few steps. */
    by(delta: number) {
      if (!now || !delta || !Number.isFinite(delta)) return;
      const from = step();
      const to = get()! + delta;
      if (stepOf(to, now.max) !== from) set(to);
      else go(Math.min(now.max, Math.max(0, from + Math.sign(delta))));
    },
    /** Silence, or back to the very step it was on. */
    mute() {
      if (!now) return;
      const at = step();
      if (at === 0) return go(Math.min(now.max, before ?? stepOf(UNKNOWN * 100, now.max)));
      before = at;
      go(0);
    },
    subscribe(fan: () => void) {
      fans.add(fan);
      return () => void fans.delete(fan);
    },
  };
}
