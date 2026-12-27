import { ASK, type News } from "./news.ts";

/* The newest videos of followed artists, kept while the page is open. No browser code, so it can be tested. */

/** Our server keeps an answer for 6 hours, so asking it more often than this rarely shows anything new. */
const KEEP_MS = 60 * 60 * 1000;

export type Answer = { results: News[]; /** Why some are missing. */ message?: string };
export type Feed = {
  news: ReadonlyMap<string, News>;
  busy: boolean;
  /** What to tell the person when some could not be loaded. */
  problem: string;
};

export const NOTHING: Feed = { news: new Map(), busy: false, problem: "" };
const FAILED = "Couldn’t load all new videos. Check your connection and try again.";

/** @param ask - gets at most ASK artists at a time. It throws, or answers with fewer, when it can't. */
export function makeFeed(ask: (ids: string[]) => Promise<Answer>, now = Date.now) {
  let state = NOTHING;
  let wanted: string[] = [];
  const got = new Map<string, number>();
  const listeners = new Set<() => void>();
  const set = (change: Partial<Feed>) => {
    state = { ...state, ...change };
    listeners.forEach((tell) => tell());
  };
  const missing = () => wanted.filter((id) => now() - (got.get(id) ?? -Infinity) >= KEEP_MS);

  return {
    get: () => state,
    on(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Loads what is missing of these, some at a time. Asking while it loads only changes what it loads next. */
    async want(ids: string[]) {
      wanted = ids;
      if (state.busy) return;
      if (!missing().length) {
        if (state.problem) set({ problem: "" });
        return;
      }
      set({ busy: true, problem: "" });
      let problem = "";
      while (!problem && missing().length) {
        const part = missing().slice(0, ASK);
        try {
          const { results, message } = await ask(part);
          for (const n of results) got.set(n.artist.id, now());
          if (part.some((id) => !got.has(id) || now() - got.get(id)! >= KEEP_MS)) problem = message ?? FAILED;
          set({ news: new Map([...state.news, ...results.map((n) => [n.artist.id, n] as const)]) });
        } catch (e) {
          problem = (e instanceof Error && e.message) || FAILED;
        }
      }
      set({ busy: false, problem });
    },
  };
}
