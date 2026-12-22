export type Guide = { title: string; href: string; body: string };

/**
 * Makes a loader that asks `get` for the guides at most once until it is told to try again.
 * `load` never rejects: `null` means they could not be loaded. The answer, even a failed one, is kept, so a
 * component that reads it while rendering gets the same promise every time and cannot start a request loop.
 * Only `retry`, called from an event such as opening the pop-up, clears a failed answer.
 */
export function makeLoader(get: () => Promise<Response>) {
  let loading: Promise<Guide[] | null> | null = null;
  let failed = false;

  const start = () =>
    get()
      .then((res) => (res.ok ? (res.json() as Promise<{ guides?: Guide[] }>) : Promise.reject(new Error(String(res.status)))))
      .then((data) => (Array.isArray(data.guides) && data.guides.length ? data.guides : Promise.reject(new Error("empty"))))
      .catch(() => null)
      .then((guides) => {
        failed = guides === null;
        return guides;
      });

  return {
    load: () => (loading ??= start()),
    /** Forgets a failed load so the next `load` asks again. Does nothing while loading or after success. */
    retry: () => {
      if (failed) {
        failed = false;
        loading = null;
      }
    },
  };
}
