import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KEEP_MS } from "../plist/age.ts";
import { mergeFollows } from "./follow.ts";
import { fetchFollows, pushFollows } from "./sync.ts";
import type { Follow } from "@/shared/lib/types";

/*
 * Runs every file in supabase/migrations in a real Postgres inside this process, and acts as signed-in people.
 * Only what Supabase itself brings is pretended: sign-in, realtime, pg_cron and its client.
 */

const FILE = "20261227120000_follows.sql";
const read = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), "utf8");
const migration = (name: string) => read(`migrations/${name}`).replace(/^create extension .*pg_cron.*$/m, "");
const person = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const chan = (n: number) => "UC" + String(n).padStart(22, "c");
const NOW = Date.now();
const DAY = 86_400_000;
const row = (n: number, more: Partial<Follow> = {}): Follow => ({ id: chan(n), name: `Artist ${n}`, thumb: "https://yt3.ggpht.com/a", checked: NOW, following: true, updatedAt: NOW, ...more });

let db: PGlite;
before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema realtime; create schema cron;
    create table auth.users (id uuid primary key);
    create table auth.sessions (id uuid primary key, user_id uuid);
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('test.jwt', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;
    create table realtime.messages (extension text);
    create function realtime.topic() returns text language sql stable as 'select null::text';
    create table cron.job (jobid bigserial, jobname text unique, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as
      'insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set schedule = s, command = c returning jobid';
    create function cron.unschedule(j bigint) returns boolean language sql as 'delete from cron.job where jobid = j returning true';
    insert into auth.users values ('${person(1)}'), ('${person(2)}'), ('${person(3)}');
  `);
  for (const name of readdirSync(new URL("../../supabase/migrations", import.meta.url)).sort()) await db.exec(migration(name));
});
after(() => db.close());

async function as<T>(n: number, sql: string, params: unknown[] = [], more = {}): Promise<T[]> {
  await db.query("select set_config('test.jwt', $1, false)", [JSON.stringify({ sub: person(n), ...more })]);
  await db.exec("set role authenticated");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role; select set_config('test.jwt', '', false)");
  }
}

/** As much of the Supabase client as the sync uses, on the real table. */
const client = (n: number) =>
  ({
    from: () => ({
      select: (cols: string) => ({
        limit: async (max: number) => {
          try {
            const rows = await as<Record<string, unknown>>(n, `select ${cols} from follows limit ${max}`);
            // The real client gets times as text.
            return { data: JSON.parse(JSON.stringify(rows)), error: null, status: 200 };
          } catch (e) {
            return { data: null, error: { message: String(e), code: (e as { code: string }).code }, status: 404 };
          }
        },
      }),
      upsert: async (rows: object[]) => {
        try {
          const cols = Object.keys(rows[0]);
          await as(
            n,
            `insert into follows (${cols}) select ${cols} from jsonb_populate_recordset(null::follows, $1::jsonb)
             on conflict (user_id, channel_id) do update set ${cols.map((c) => `${c} = excluded.${c}`)}`,
            [JSON.stringify(rows)],
          );
          return { error: null, status: 201 };
        } catch (e) {
          return { error: { message: String(e), code: (e as { code: string }).code }, status: 400 };
        }
      },
    }),
  }) as unknown as SupabaseClient;

test("followed artists reach the person's other devices, and nobody else", async () => {
  const mine = [row(1), row(2, { name: "", thumb: "", checked: undefined }), row(3, { following: false })];
  await pushFollows(client(1), mine);
  const got = (await fetchFollows(client(1)))!.sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(got, mine);
  assert.deepEqual(await fetchFollows(client(2)), []);
  await pushFollows(client(1), [row(1, { following: false, updatedAt: NOW + 1 })]);
  assert.equal((await fetchFollows(client(1)))!.find((f) => f.id === chan(1))!.following, false);
});

test("others can't write into an account, a paired guest has none, and odd rows are refused", async () => {
  await assert.rejects(as(2, "insert into follows (user_id, channel_id) values ($1, $2)", [person(1), chan(9)]), { code: "42501" });
  await assert.rejects(as(2, "insert into follows (channel_id) values ($1)", [chan(9)], { is_anonymous: true }), { code: "42501" });
  for (const [cols, value] of [["channel_id", "'nope'"], ["channel_id, name", `'${chan(9)}', 'No age'`], ["channel_id, name, checked_at", `'${chan(9)}', repeat('x', 201), now()`]])
    await assert.rejects(as(2, `insert into follows (${cols}) values (${value})`), { code: "23514" });
  await assert.rejects(as(2, "delete from follows"), { code: "42501" });
});

test("details that are too old are never sent", async () => {
  await pushFollows(client(2), [row(1, { checked: NOW - KEEP_MS })]);
  assert.deepEqual((await fetchFollows(client(2)))!.map((f) => [f.name, f.checked]), [["", undefined]]);
});

test("the daily job deletes old names, and never beats a change the person made", async () => {
  await db.query("delete from follows");
  await pushFollows(client(1), [row(1), row(2)]);
  await db.query("update follows set checked_at = $1 where channel_id = $2", [new Date(NOW - 28 * DAY - 1000).toISOString(), chan(1)]);
  await db.exec("select public.clean_old_artists()");
  const remote = (await fetchFollows(client(1)))!.sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(remote, [row(1, { name: "", thumb: "", checked: undefined }), row(2)]);
  assert.equal(mergeFollows([row(1, { following: false, updatedAt: NOW + 1 })], remote).find((f) => f.id === chan(1))!.following, false);
  assert.deepEqual((await db.query("select schedule from cron.job where jobname = 'clean-old-artists'")).rows, [{ schedule: "27 3 * * *" }]);
});

test("an account keeps 500 rows, and those still followed stay", async () => {
  await pushFollows(client(3), Array.from({ length: 700 }, (_, i) => row(i, { following: i < 90, updatedAt: NOW + i })));
  const all = (await fetchFollows(client(3)))!;
  assert.deepEqual([all.length, all.filter((f) => f.following).length], [500, 90]);
  assert.equal((await fetchFollows(client(1)))!.length, 2, "other people keep theirs");
});

test("the file can run twice and be taken back, and without its table the sync says so instead of failing", async () => {
  await db.exec(migration(FILE));
  assert.equal((await fetchFollows(client(1)))!.length, 2);
  for (const fn of ["trim_follows()", "clean_old_artists()"])
    assert.deepEqual((await db.query(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') ok`)).rows, [{ ok: false }]);
  await db.exec(read(`rollbacks/${FILE}`));
  assert.equal(await fetchFollows(client(1)), null);
  assert.deepEqual((await db.query("select 1 from cron.job where jobname = 'clean-old-artists'")).rows, []);
});
