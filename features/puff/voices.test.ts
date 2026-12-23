import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, portable } from "../settings/safe.ts";
import { MAX_SPOKEN, NATURAL, clip, isNatural, naturalVoice, rankVoices } from "./voices.ts";

const v = (name: string, lang: string) => ({ name, lang, voiceURI: name });

test("the best voices in the app's language come first, and none is lost", () => {
  const list = [
    v("Microsoft David - English (United States)", "en-US"),
    v("Google español", "es-ES"),
    v("Microsoft Hazel - English (Great Britain)", "en-GB"),
    v("Microsoft Sonia Online (Natural) - English (United Kingdom)", "en-GB"),
    v("Microsoft Pablo", "es-ES"),
    v("Microsoft Aria Online (Natural) - English (United States)", "en-US"),
  ];
  assert.deepEqual(
    rankVoices(list, "en-US").map((x) => x.name.replace(/ - .*/, "")),
    ["Microsoft Aria Online (Natural)", "Microsoft Sonia Online (Natural)", "Microsoft David", "Microsoft Hazel", "Google español", "Microsoft Pablo"],
  );
  assert.equal(rankVoices(list, "es")[0].name, "Google español");
  assert.equal(rankVoices([v("Siri", "en_US")], "en-US").length, 1);
  assert.deepEqual(rankVoices([], "en"), []);
});

test("a natural voice is saved in the existing voice setting, and older choices stay as they are", () => {
  for (const { id } of NATURAL) {
    assert.equal(clean({ voice: id }).voice, id);
    assert.equal(portable({ voice: id }).voice, id); // synced like any other voice, so no database change
    assert.ok(isNatural(id));
  }
  const old = "Microsoft David - English (United States)";
  assert.equal(clean({ voice: old }).voice, old);
  assert.ok(!isNatural(old));
  assert.equal(clean({}).voice, "");
  // One from a newer app: still natural, so Puff falls back and is not silent.
  assert.ok(isNatural("natural:Someone"));
  assert.equal(naturalVoice("natural:Someone"), undefined);
});

test("a long text is cut at the end of a sentence, or else between words", () => {
  assert.equal(clip("  Hello.  "), "Hello.");
  assert.equal(clip("First one. Second one. " + "x".repeat(300)), "First one. Second one.");
  assert.equal(clip("One. Two", 5), "One.");
  const words = clip("word ".repeat(100));
  assert.ok(words.length <= MAX_SPOKEN && words.endsWith("word"));
  assert.equal(clip("これは文です。" + "あ".repeat(300)), "これは文です。");
  assert.equal(clip("y".repeat(300)).length, MAX_SPOKEN);
});
