import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

/** See "Effects" in AGENTS.md. Removing effects never needs a change here. */
const MAX = 29;

test("no new useEffect or useLayoutEffect calls", () => {
  const found = ["features", "app", "shared"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .flatMap((file) =>
        Array(readFileSync(`${dir}/${file}`, "utf8").match(/\buse(Layout)?Effect\s*\(/g)?.length ?? 0).fill(`${dir}/${file}`),
      ),
  );
  assert.ok(found.length <= MAX, `${found.length} effect calls, at most ${MAX} allowed. See AGENTS.md:\n${found.join("\n")}`);
});
