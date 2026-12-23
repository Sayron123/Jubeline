import { download, downloadBytes, DownloadFailed, isDownloaded, removeDownload, type FileDeps, type Problem } from "./kokoro-files.ts";
import { live } from "../../shared/lib/live.ts";

export type KokoroState =
  | { step: "none"; problem?: Problem }
  | { step: "loading"; done: number; total: number }
  | { step: "ready" };

/** The download as Settings shows it. It keeps going when Settings closes. */
export function makeStore(deps: FileDeps) {
  let cancel: AbortController | null = null;
  const total = downloadBytes(deps.engine, deps.files);

  const state = live<KokoroState>(async (last) => {
    if (last?.step === "loading") return last;
    const have = await isDownloaded(deps).catch(() => false);
    return have ? { step: "ready" } : { step: "none", problem: last?.step === "none" ? last.problem : undefined };
  });

  return {
    subscribe: state.subscribe,
    get: state.get,
    total,

    /** Only the Download button calls this. */
    async start() {
      if (cancel) return;
      const mine = (cancel = new AbortController());
      let shown = -1;
      state.set({ step: "loading", done: 0, total });
      try {
        await download(deps, mine.signal, (done) => {
          const percent = Math.floor((done / total) * 100);
          if (percent === shown || mine.signal.aborted) return;
          shown = percent;
          state.set({ step: "loading", done, total });
        });
        state.set({ step: "ready" });
      } catch (err) {
        state.set({ step: "none", problem: mine.signal.aborted ? undefined : err instanceof DownloadFailed ? err.problem : "connection" });
      } finally {
        cancel = null;
      }
    },

    cancel: () => cancel?.abort(),

    async remove() {
      await removeDownload(deps);
      state.set({ step: "none" });
    },
  };
}
