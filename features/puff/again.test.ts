import { test } from "node:test";
import assert from "node:assert/strict";
import { wanted } from "./again.ts";

test("asking to try again sends the last request again", () => {
  for (const said of ["try again", "Try again!", "again", "retry", "please try it again", "ok try again please", "do that again", "Try once more."])
    assert.equal(wanted(said, "play Alice"), "play Alice", said);
});

test("without a last request, or with something else in it, the message stays", () => {
  assert.equal(wanted("try again", null), "try again");
  for (const said of ["play Try Again by Aaliyah", "again and again", "play it again", "play again", "try jazz"])
    assert.equal(wanted(said, "play Alice"), said);
});
