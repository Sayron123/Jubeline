// Daily cap and TTL cache for the YouTube search route.
// YouTube resets quota at midnight Pacific time, so the cap does too.

export function pacificDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export class DailyCap {
  private day = "";
  private count = 0;
  private locked = false;
  private readonly cap: number;
  private readonly clock: () => Date;

  constructor(cap: number, clock: () => Date = () => new Date()) {
    this.cap = cap;
    this.clock = clock;
  }

  private roll() {
    const today = pacificDay(this.clock());
    if (today !== this.day) {
      this.day = today;
      this.count = 0;
      this.locked = false;
    }
  }

  /** Reserve one call. Returns false when the cap is reached. */
  take(): boolean {
    this.roll();
    if (this.locked || this.count >= this.cap) return false;
    this.count += 1;
    return true;
  }

  /** YouTube itself said the quota is gone: stop until reset. */
  lock() {
    this.roll();
    this.locked = true;
  }

  get used() {
    this.roll();
    return this.count;
  }

  get remaining() {
    this.roll();
    return this.locked ? 0 : Math.max(0, this.cap - this.count);
  }
}

export class TtlCache<T> {
  private map = new Map<string, { value: T; expires: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(ttlMs: number, maxEntries = 500, now: () => number = Date.now) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
  }

  get(key: string): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T) {
    if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expires: this.now() + this.ttlMs });
  }
}
