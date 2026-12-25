import { runGemini, type GeminiResult } from "./ai.ts";
import { CASES, SEARCH_RESULTS, SONGS, grade } from "./score-set.ts";

/*
 * Sends the fixed requests to the real Gemini and prints how many Puff got right: npm run puff:score
 * It reads GEMINI_API_KEY and GEMINI_MODEL from the environment and makes about 50 small calls, which count
 * toward that key's limit. The songs are made up and nothing is searched on YouTube.
 */
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
if (!key) {
  console.error("Set GEMINI_API_KEY first.");
  process.exit(1);
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function call(body: Record<string, unknown>): Promise<GeminiResult> {
  for (let tries = 1; ; tries++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key! },
      body: JSON.stringify(body),
    });
    if (res.ok) return (await res.json()) as GeminiResult;
    if (tries === 4 || (res.status !== 429 && res.status < 500)) throw new Error(`Gemini answered ${res.status}`);
    await pause(res.status === 429 ? 20_000 : 2_000);
  }
}

const player = { playing: true, title: "Holocene", channel: "Bon Iver", queueLength: 3, volume: 70, shuffle: false, repeat: "off" as const };
let right = 0;
for (const c of CASES) {
  let searches = 0;
  let wrong: string;
  try {
    const got = await runGemini(c.say, player, {
      call,
      mine: c.mine ? SONGS : undefined,
      search: async () => (searches++, { ok: true, results: SEARCH_RESULTS }),
    });
    wrong = grade(c, got, searches);
  } catch (err) {
    wrong = err instanceof Error ? err.message : "failed";
  }
  if (!wrong) right++;
  console.log(`${wrong ? "wrong" : "right"}  ${c.say}${wrong ? `  (${wrong})` : ""}`);
}
console.log(`\n${model}: ${right} of ${CASES.length} right`);
