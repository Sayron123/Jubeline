import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { KEEP_MS, bare } from "./age.ts";
import { FRESH_MS, due, newest, renew } from "./fresh.ts";
import { mergeHistory, mergeLikes, mergePlaylists } from "./merge.ts";
import type { Track } from "@/shared/lib/types";

/*
 * Runs supabase/migrations/20261225130000_old_songs.sql in a real Postgres inside this process. Only what Supabase
 * itself brings is pretended: sign-in, realtime and pg_cron, so the schedule is checked but not waited for.
 */

const FILE = "20261225130000_old_songs.sql";
const read = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), "utf8");
/** The pretended pg_cron can't be installed as an extension. */
const migration = read(`migrations/${FILE}`).replace(/^create extension .*pg_cron.*$/m, "");

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const USER = "00000000-0000-4000-8000-000000000001";
const LIST = "00000000-0000-4000-8000-00000000000a";
const id = (n: number) => String(n).padStart(11, "v");
const song = (n: number, more: Partial<Track> = {}): Track => ({ id: id(n), title: `Title ${n}`, channel: "Channel", thumb: "https://i.ytimg.com/x.jpg", ...more });
const iso = (at: number) => new Date(at).toISOString();

let db: PGlite;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema realtime; create schema cron;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    create function auth.jwt() returns jsonb language sql stable as 'select null::jsonb';
    create table realtime.messages (extension text);
    create function realtime.topic() returns text language sql stable as 'select null::text';
    create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as
      'insert into cron.job (jobname, schedule, command) values (n, s, c)
       on conflict (jobname) do update set schedule = s, command = c returning jobid';
    create function cron.unschedule(j bigint) returns boolean language sql as 'delete from cron.job where jobid = j returning true';
    insert into auth.users values ('${USER}');
  `);
  await db.exec(read("migrations/20261219000000_phase3.sql"));
  await db.exec(migration);
});
after(() => db.close());

async function fill(tracks: unknown[], at = NOW) {
  await db.exec("delete from public.playlists; delete from public.likes; delete from public.history");
  await db.query("insert into public.playlists (id, user_id, name, tracks, updated_at) values ($1, $2, 'Mine', $3, $4)", [LIST, USER, JSON.stringify(tracks), iso(at)]);
}
const clean = () => db.exec("select public.clean_old_songs()");
const list = async () => (await db.query<{ tracks: Track[]; updated_at: Date }>("select tracks, updated_at from public.playlists")).rows[0];

test("only details that are too old go, in order, and the playlist keeps its edit time", async () => {
  const kept = song(2, { checked: NOW - KEEP_MS + 60_000 });
  await fill([song(1, { checked: NOW - KEEP_MS, kids: true }), kept, song(3, { checked: 1 })], NOW - 40 * DAY);
  await clean();
  const { tracks, updated_at } = await list();
  assert.deepEqual(tracks, [bare(id(1)), kept, bare(id(3))]);
  assert.equal(updated_at.getTime(), NOW - 40 * DAY);
});

test("the limit leaves room for the app's own refresh and for one missed run", () => {
  assert.ok(FRESH_MS < KEEP_MS);
  assert.ok(KEEP_MS + 2 * DAY <= 30 * DAY);
});

test("likes and history are cleaned too, also a removed like", async () => {
  await fill([]);
  const old = JSON.stringify(song(1, { checked: NOW - 31 * DAY }));
  await db.query("insert into public.likes (user_id, video_id, track, liked, updated_at) values ($1, $2, $3, false, $4)", [USER, id(1), old, iso(NOW)]);
  await db.query("insert into public.history (user_id, video_id, track, played_at) values ($1, $2, $3, $4)", [USER, id(1), old, iso(NOW)]);
  await clean();
  for (const table of ["likes", "history"])
    assert.deepEqual((await db.query<{ track: Track }>(`select track from public.${table}`)).rows, [{ track: bare(id(1)) }], table);
});

test("a song that was never checked is kept for 21 days, and editing the playlist does not start that again", async () => {
  await fill([song(1)], NOW - 20 * DAY);
  await clean();
  const [first] = (await list()).tracks;
  assert.deepEqual(first, song(1, { seen: NOW - 20 * DAY }));
  await fill([{ ...first, seen: NOW - 21 * DAY }], NOW);
  await clean();
  assert.deepEqual((await list()).tracks, [bare(id(1))]);
  await fill([song(1)], NOW - 21 * DAY);
  await clean();
  assert.deepEqual((await list()).tracks, [bare(id(1))]);
});

test("a second run changes nothing, and odd data does not stop the job", async () => {
  const odd = ["text", null, 5, { id: id(4), title: "x", checked: "soon" }];
  await fill([...odd, song(1, { checked: 1 })]);
  await clean();
  const once = (await list()).tracks;
  assert.deepEqual(once.slice(0, 3), odd.slice(0, 3));
  assert.deepEqual(once[4], bare(id(1)));
  const row = () => db.query("select xmin::text from public.playlists").then((r) => r.rows);
  const version = await row();
  await clean();
  assert.deepEqual(await row(), version);
});

test("search results past their time are deleted, others stay", async () => {
  await db.exec(`insert into public.api_cache values ('search', 'old', '[]', now() - interval '1 minute'), ('search', 'new', '[]', now() + interval '1 day')`);
  await clean();
  assert.deepEqual((await db.query("select key from public.api_cache")).rows, [{ key: "new" }]);
});

test("a cleaned song reaches the person's device, is asked about at once and goes back filled in", async () => {
  const mine = [{ id: LIST, name: "Mine", tracks: [song(1, { checked: NOW - 40 * DAY })], updatedAt: NOW - 40 * DAY }];
  await fill(mine[0].tracks, mine[0].updatedAt);
  await clean();
  const row = await list();
  const remote = [{ ...mine[0], tracks: row.tracks, updatedAt: row.updated_at.getTime() }];
  const likes = [{ track: song(1, { checked: NOW - 40 * DAY }), liked: true, updatedAt: 5 }];
  const all = {
    queue: [],
    playlists: mergePlaylists(mine, remote),
    likes: mergeLikes(likes, [{ ...likes[0], track: bare(id(1)) }]),
    history: mergeHistory([], [{ track: bare(id(1)), at: 1 }]),
  };
  assert.deepEqual(all.playlists[0].tracks, [bare(id(1))]);
  assert.deepEqual(due(all, NOW), [id(1)]);

  const fresh = song(1, { title: "New name", checked: NOW });
  const next = renew(all, newest({ ...all, queue: [fresh] }, NOW));
  assert.deepEqual([next.playlists[0].tracks[0], next.likes[0].track, next.history[0].track], [fresh, fresh, fresh]);
  assert.ok((next.playlists[0].updatedAt ?? 0) > remote[0].updatedAt && next.likes[0].updatedAt > 5);
});

test("a cleaned copy never beats a change the person made", async () => {
  await fill([song(1, { checked: 1 })], 1000);
  await clean();
  const remote = [{ id: LIST, name: "Mine", tracks: (await list()).tracks, updatedAt: (await list()).updated_at.getTime() }];
  const edited = [{ id: LIST, name: "Renamed", tracks: [song(1), song(2)], updatedAt: 1001 }];
  assert.deepEqual(mergePlaylists(edited, remote), edited);
});

test("only the database itself can run it", async () => {
  for (const role of ["anon", "authenticated"])
    for (const fn of ["clean_old_songs()", "keep_song(jsonb, timestamptz)", "keep_songs(jsonb, timestamptz)"])
      assert.deepEqual((await db.query(`select has_function_privilege('${role}', 'public.${fn}', 'execute') ok`)).rows, [{ ok: false }]);
});

test("the job is scheduled once, however often the migration runs, and the rollback removes all of it", async () => {
  await db.exec(migration);
  assert.deepEqual((await db.query("select jobname, schedule, command from cron.job")).rows, [
    { jobname: "clean-old-songs", schedule: "17 3 * * *", command: "select public.clean_old_songs()" },
  ]);
  await db.exec(read(`rollbacks/${FILE}`));
  assert.deepEqual((await db.query("select 1 from cron.job")).rows, []);
  assert.deepEqual((await db.query("select proname from pg_proc where proname in ('clean_old_songs', 'keep_song', 'keep_songs')")).rows, []);
});
