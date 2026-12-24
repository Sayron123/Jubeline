export type Time = { time: number; duration: number };

const ZERO: Time = { time: 0, duration: 0 };

/**
 * Where the song is, in seconds. It changes twice a second, so it lives outside React state: only the parts that show
 * it render again (useClock), not the whole player.
 */
export function makeClock() {
  let now = ZERO;
  const fans = new Set<() => void>();
  return {
    get: () => now,
    set(next: Partial<Time>) {
      const { time, duration } = { ...now, ...next };
      if (time === now.time && duration === now.duration) return;
      now = { time, duration };
      for (const tell of fans) tell();
    },
    subscribe(tell: () => void) {
      fans.add(tell);
      return () => void fans.delete(tell);
    },
  };
}

export type Clock = ReturnType<typeof makeClock>;
