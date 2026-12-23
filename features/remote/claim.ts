import type { lastPc } from "./last.ts";
import { CLAIM_TEXT } from "./words.ts";

type Opts = {
  last: ReturnType<typeof lastPc>;
  sessionUserId: () => Promise<string | undefined>;
  claimOnServer: (code: string) => Promise<{ me: string; owner: string } | { error: string }>;
};

export function codeClaimer({ last, sessionUserId, claimOnServer }: Opts) {
  let lastDeadCode = "";

  return {
    /** Makes the code's PC the one the remote opens. Returns what went wrong, or null. */
    async use(code: string): Promise<string | null> {
      const now = last.get();
      if (now?.spentCode === code && now.me === (await sessionUserId())) {
        last.reopen();
        return null;
      }
      if (code === lastDeadCode) return CLAIM_TEXT.invalid;
      const res = await claimOnServer(code);
      if ("error" in res) {
        if (res.error === CLAIM_TEXT.invalid) lastDeadCode = code;
        return res.error;
      }
      last.choose(res.me, res.owner, { code });
      return null;
    },
    forgetEndedPairing() {
      lastDeadCode = last.get()?.spentCode || lastDeadCode;
      last.clear();
    },
  };
}
