import type { lastPc } from "./last.ts";
import { CLAIM_TEXT } from "./words.ts";

type Opts = {
  last: ReturnType<typeof lastPc>;
  /** The id of this phone's session, or undefined without one. */
  session: () => Promise<string | undefined>;
  /** Asks the server, where every code that doesn't work counts as a wrong try. */
  claim: (code: string) => Promise<{ me: string; owner: string } | { error: string }>;
};

/** Uses pairing codes. A code works once, so one this phone already used never goes to the server again. */
export function codeClaimer({ last, session, claim }: Opts) {
  let dead = ""; // the last code that is known not to work

  return {
    /** Makes the code's PC the one the remote opens. Returns what went wrong, or null. */
    async use(code: string): Promise<string | null> {
      const now = last.get();
      if (now?.used === code && now.me === (await session())) {
        last.again();
        return null;
      }
      if (code === dead) return CLAIM_TEXT.invalid;
      const res = await claim(code);
      if ("error" in res) {
        if (res.error === CLAIM_TEXT.invalid) dead = code;
        return res.error;
      }
      last.choose(res.me, res.owner, { code });
      return null;
    },
    /** Forgets a PC that no longer lets this phone in. */
    drop() {
      dead = last.get()?.used || dead;
      last.clear();
    },
  };
}
