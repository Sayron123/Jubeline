import { test } from "node:test";
import assert from "node:assert/strict";
import { DELETE } from "./route.ts";

const id = "4e116622-1879-4e1b-859a-ec877d29cd68";

test("account deletion needs a live, non-anonymous session and matching confirmation", async (ctx) => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://auth.invalid",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-public",
    SUPABASE_SERVICE_ROLE_KEY: "test-admin",
  };
  const prev = { ...process.env };
  Object.assign(process.env, env);
  ctx.after(() => {
    for (const key of Object.keys(env)) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  });
  let active: string | null = null;
  let deleted = 0;
  ctx.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, opts: RequestInit) => {
    const req = new Request(input, opts);
    if (req.url === env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/active_account") {
      assert.equal(req.headers.get("authorization"), "Bearer test-session");
      assert.equal(req.headers.get("apikey"), env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
      return Response.json(active);
    }
    assert.equal(req.url, env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/admin/users/" + id);
    assert.equal(req.headers.get("apikey"), env.SUPABASE_SERVICE_ROLE_KEY);
    if (req.method === "DELETE") {
      assert.deepEqual(await req.json(), { should_soft_delete: false });
      deleted++;
    }
    return Response.json({ id });
  });

  const run = (confirm: string, auth = "Bearer test-session") => DELETE(new Request("https://test.invalid/api/account", {
    method: "DELETE", headers: { authorization: auth, "x-confirm-delete": confirm },
  }));
  assert.equal((await run(id, "")).status, 401);
  assert.equal((await run(id)).status, 403);
  active = id;
  assert.equal((await run("other-account")).status, 409);
  assert.equal(deleted, 0);
  assert.equal((await run(id)).status, 204);
  assert.equal(deleted, 1);
});
