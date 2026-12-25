import { test } from "node:test";
import assert from "node:assert/strict";
import { foundText, headingOf, holdFor, MIN_SHOWN, plan, SHOW_AFTER } from "./find.ts";

test("text is searched for, a link is opened", () => {
  assert.deepEqual(plan("Galway girl"), { url: "/api/search?q=Galway%20girl", kind: "search", label: "Searching for “Galway girl”…" });
  assert.equal(plan("https://youtu.be/dQw4w9WgXcQ").kind, "video");
  assert.equal(plan("https://youtu.be/dQw4w9WgXcQ").label, "Opening the link…");
  assert.equal(plan("https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG").kind, "playlist");
});

test("a long search is cut inside the quotes, without splitting an emoji", () => {
  assert.equal(plan("a".repeat(48)).label, `Searching for “${"a".repeat(48)}”…`);
  assert.equal(plan("a".repeat(49)).label, `Searching for “${"a".repeat(48)}…”`);
  assert.equal(plan("a".repeat(47) + "🎵🎵").label, `Searching for “${"a".repeat(47)}🎵…”`);
});

test("only an answer that would make the loader flash is held back", () => {
  assert.equal(holdFor(0), 0);
  assert.equal(holdFor(SHOW_AFTER), 0);
  assert.equal(holdFor(SHOW_AFTER + 1), MIN_SHOWN - 1);
  assert.equal(holdFor(SHOW_AFTER + MIN_SHOWN), 0);
  assert.equal(holdFor(5000), 0);
});

test("says how many songs were found; none is left to the notice", () => {
  assert.equal(foundText(0), "");
  assert.equal(foundText(1), "1 song found.");
  assert.equal(foundText(20), "20 songs found.");
});

test("the results say which search they belong to, and a link is not written out", () => {
  assert.equal(headingOf("search", "Galway girl"), "On YouTube: “Galway girl”");
  assert.equal(headingOf("playlist", "https://youtube.com/playlist?list=x"), "From your link");
});
