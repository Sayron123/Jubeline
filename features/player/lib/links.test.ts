import { test } from "node:test";
import assert from "node:assert/strict";
import type { Who } from "../../auth/identity.ts";
import { LinkLimitError, limitMessage, linkFetch } from "./links.ts";
import { YouTubeError } from "./youtube.ts";

test("pasted links stop at the person's limit, then at the app's, before YouTube is asked", async (ctx) => {
  const env = {
    YOUTUBE_API_KEY: "test-placeholder",
    LINK_USER_DAILY_CAP: "4",
    LINK_GUEST_DAILY_CAP: "2",
    // Memory counters only.
    NEXT_PUBLIC_SUPABASE_URL: "",
    SUPABASE_URL: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
  };
  const prev = { ...process.env };
  Object.assign(process.env, env);
  ctx.after(() => {
    for (const name of Object.keys(env)) {
      if (prev[name] === undefined) delete process.env[name];
      else process.env[name] = prev[name];
    }
  });
  let asked = 0;
  ctx.mock.method(globalThis, "fetch", async () => {
    asked++;
    return Response.json({ items: [] });
  });
  const ask = (who: Who | null, own: string | null = null) => linkFetch("videos", { id: "x" }, who, own);
  const guest = (n: number): Who => ({ key: `g:${n}`, kind: "guest" });
  const user: Who = { key: "u:1", kind: "user" };

  await ask(guest(0));
  await ask(guest(0));
  await assert.rejects(ask(guest(0)), (e) => e instanceof LinkLimitError && /Sign in for more/.test(e.message));
  for (let i = 0; i < 4; i++) await ask(user);
  await assert.rejects(ask(user), (e) => e instanceof LinkLimitError && !/Sign in/.test(e.message));
  assert.equal(asked, 6, "refused requests never reach YouTube");

  await ask(guest(0), "personal-key-placeholder");
  assert.equal(asked, 7, "a personal key skips the limits");

  let n = 0;
  while (n < 10_000) {
    try {
      await ask(null);
    } catch (e) {
      assert.match(limitMessage(e) ?? "", /off until midnight/);
      break;
    }
    n++;
  }
  assert.equal(n, 9000 - 6, "the app stops below Google's 10,000, and refused requests did not count");
  await assert.rejects(ask(guest(1)), LinkLimitError);
});

test("YouTube's own limit gets a message, other errors don't", () => {
  assert.equal(limitMessage(new YouTubeError("x", 403, true)), "YouTube limit reached for today.");
  assert.equal(limitMessage(new YouTubeError("x", 403)), null);
  assert.equal(limitMessage(new Error("x")), null);
});
