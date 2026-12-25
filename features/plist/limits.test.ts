import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

/*
 * Runs every file in supabase/migrations in a real Postgres inside this process, and acts as signed-in people.
 * Only what Supabase itself brings is pretended: sign-in, realtime and pg_cron.
 */

const FILE = "20261225140000_fair_limits.sql";
const read = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), "utf8");
/** The pretended pg_cron can't be installed as an extension. */
const migration = (name: string) => read(`migrations/${name}`).replace(/^create extension .*pg_cron.*$/m, "");

const person = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const id = (n: number) => String(n).padStart(11, "v");
/** Longer than most real songs, with letters that take three bytes and an address that differs each time. */
const song = (n: number) => ({ id: id(n), title: `${n} ${"夜の歌".repeat(8)} ${n * 7919}`, channel: `Channel ${n * 104729} - Topic`, thumb: `https://i.ytimg.com/vi/${id(n)}/mqdefault.jpg`, checked: Date.now() - n });
const songs = (count: number, from = 0) => Array.from({ length: count }, (_, i) => song(from + i));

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
    grant usage on schema auth, public to authenticated;
    create table realtime.messages (extension text);
    create function realtime.topic() returns text language sql stable as 'select null::text';
    create table cron.job (jobname text, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as 'insert into cron.job values (n, s, c) returning 1::bigint';
    insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 200) n;
  `);
  for (const name of readdirSync(new URL("../../supabase/migrations", import.meta.url)).sort()) await db.exec(migration(name));
});
after(() => db.close());

async function as<T>(n: number, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query("select set_config('test.jwt', $1, false)", [JSON.stringify({ sub: person(n) })]);
  await db.exec("set role authenticated");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role; select set_config('test.jwt', '', false)");
  }
}
const FULL = { code: "54000" };
const list = (n: number, uuid: string, tracks: unknown[]) =>
  as(n, "insert into playlists (id, name, tracks) values ($1, 'Mine', $2) on conflict (id) do update set tracks = excluded.tracks", [uuid, JSON.stringify(tracks)]);
const like = (n: number, video: string, track: unknown) =>
  as(n, "insert into likes (video_id, track) values ($1, $2) on conflict (user_id, video_id) do update set track = excluded.track", [video, JSON.stringify(track)]);
const claim = async (n: number, code: string) => (await as<{ owner_id: string | null; problem: string | null }>(n, "select * from claim_pair_code($1)", [code]))[0];

test("a very big library still fits: 20 full playlists and 5,000 likes", async () => {
  for (let i = 0; i < 20; i++) await list(1, person(1000 + i), songs(2000, i * 2000));
  await as(1, "insert into likes (video_id, track) select t ->> 'id', t from jsonb_array_elements($1::jsonb) t", [JSON.stringify(songs(5000))]);
});

test("one song or playlist can't be huge", async () => {
  const huge = { ...song(1), title: "x".repeat(4000) };
  await assert.rejects(like(2, id(1), huge), FULL);
  await assert.rejects(as(2, "insert into history (video_id, track, played_at) values ($1, $2, now())", [id(1), JSON.stringify(huge)]), FULL);
  await assert.rejects(list(2, person(2000), [{ ...song(1), title: "x".repeat(3_000_000) }]), FULL);
  await like(2, id(1), song(1));
  await assert.rejects(like(2, id(1), huge), FULL, "nor by changing a saved one");
});

test("a full library refuses more until something is deleted, and other people don't notice", async () => {
  const noise = () => Array.from({ length: 2000 }, () => ({ id: id(1), title: Array.from({ length: 40 }, () => Math.random().toString(36).slice(2)).join("") }));
  const fill = async () => {
    for (let i = 0; i < 40; i++) await list(3, person(3000 + i), noise());
  };
  await assert.rejects(fill(), FULL);
  await assert.rejects(as(3, "insert into playlists (id, name) select gen_random_uuid(), 'Empty' from generate_series(1, 100000)"), FULL, "empty ones count too");
  await list(4, person(4000), songs(10));
  await list(3, person(3000), []);
  await list(3, person(3999), songs(10));
});

test("history keeps 200 plays, also when they have the same time", async () => {
  await as(5, "insert into history (video_id, track, played_at) select lpad(n::text, 11, 'v'), '{}', '2026-01-01' from generate_series(1, 500) n");
  await as(5, "insert into history (video_id, track, played_at) values ($1, '{}', '2026-01-02')", [id(999)]);
  const [{ count, newest }] = await as<{ count: number; newest: string }>(5, "select count(*)::int, (array_agg(video_id order by played_at desc))[1] as newest from history");
  assert.deepEqual({ count, newest }, { count: 200, newest: id(999) });
});

test("the daily job runs for everybody, also when a row is over the limit", async () => {
  await db.query("insert into likes (user_id, video_id, track, updated_at) values ($1, $2, $3, now())", [person(6), id(1), JSON.stringify({ ...song(1), checked: undefined, title: "x".repeat(5000) })]);
  await db.query("update likes set track = track || '{\"checked\": 1}' where user_id = $1", [person(2)]);
  await db.exec("select clean_old_songs()");
  assert.equal((await as<{ title: string }>(2, "select track ->> 'title' as title from likes"))[0].title, "Loading song details");
});

test("wrong codes lock the phone that typed them, not everybody", async () => {
  const [{ pair_code: code }] = await as<{ pair_code: string }>(7, "select * from create_pair_code()");
  for (let phone = 10; phone < 30; phone++) for (let i = 0; i < 5; i++) assert.equal((await claim(phone, "00000000")).problem, "invalid");
  assert.equal((await claim(10, code)).problem, "locked");
  assert.deepEqual(await claim(50, code), { owner_id: person(7), problem: null });
  assert.equal((await claim(51, code)).problem, "invalid", "a code works once");
});

test("people can't call the limits themselves, and the file can run twice and be taken back", async () => {
  for (const name of ["limit_row_size", "limit_library_size", "trim_history"])
    assert.equal((await db.query<{ may: boolean }>("select has_function_privilege('authenticated', $1, 'execute') as may", [`public.${name}()`])).rows[0].may, false, name);
  await db.exec(migration(FILE));
  await db.exec(read(`rollbacks/${FILE}`));
  await like(8, id(1), { ...song(1), title: "x".repeat(5000) });
  await db.exec(migration(FILE));
  await assert.rejects(like(8, id(1), { ...song(1), title: "x".repeat(5000) }), FULL);
});
