import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { mergePlaylists } from "./merge.ts";
import { fetchPictures, fetchStamps, pushPicture, stale, unsent, type Stamps } from "./picture-sync.ts";
import { putPictures, setPicture } from "./picture.ts";
import { fetchRemote, pushPlaylists } from "./sync.ts";
import type { Plist } from "@/shared/lib/types";

type Row = Record<string, unknown> & { id: string };
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const pic = (body: string) => "data:image/webp;base64," + body;
const pl = (id: string, more: Partial<Plist> = {}): Plist => ({ id, name: "Mix", tracks: [], deleted: false, updatedAt: 1000, ...more });

/** The playlists table as PostgREST serves it, with or without the picture columns. */
function server(columns: { pictures: boolean }) {
  const rows = new Map<string, Row>();
  const asked: string[] = [];
  const answer = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    if (!url.pathname.endsWith("/playlists")) return answer(method === "GET" ? [] : null, method === "GET" ? 200 : 201);
    asked.push(method + " " + decodeURIComponent(url.search) + " " + (init?.body ?? ""));
    if (!columns.pictures && /picture/.test(url.search)) return answer({ code: "42703", message: "column playlists.picture does not exist" }, 400);
    if (method === "POST") {
      const sent = JSON.parse(String(init?.body)) as Row[];
      if (!columns.pictures && sent.some((r) => "picture" in r)) return answer({ code: "PGRST204", message: "Could not find the 'picture' column" }, 400);
      // An upsert changes only the columns it names.
      for (const r of sent) rows.set(r.id, { ...rows.get(r.id), ...r });
      return answer(null, 201);
    }
    if (method === "PATCH") {
      const id = url.searchParams.get("id")!.slice(3);
      const before = /picture_at\.lt\."(.+?)"/.exec(url.searchParams.get("or")!)![1];
      const row = rows.get(id);
      if (row && (!row.picture_at || String(row.picture_at) < before)) rows.set(id, { ...row, ...JSON.parse(String(init?.body)) });
      return answer(null, 204);
    }
    const names = url.searchParams.get("select")!.split(",");
    const ids = url.searchParams.get("id");
    const found = [...rows.values()].filter((r) => (!ids || ids.includes(r.id)) && (!url.searchParams.has("picture_at") || r.picture_at));
    return answer(found.map((r) => Object.fromEntries(names.map((n) => [n, r[n] ?? null]))));
  };
  const sb = createClient("https://db.example", "key", { global: { fetch }, auth: { persistSession: false } });
  return { sb, rows, asked, columns };
}
type Server = ReturnType<typeof server>;

/** One round as in use-sync.ts: pull, then send, then load changed pictures. */
async function sync({ sb }: Server, mine: Plist[]) {
  const [remote, stamps] = await Promise.all([fetchRemote(sb), fetchStamps(sb)]);
  let all = mergePlaylists(mine, remote.playlists);
  const have = new Map(remote.playlists.map((p) => [p.id, p.updatedAt ?? 0]));
  await pushPlaylists(sb, all.filter((p) => !have.has(p.id) || have.get(p.id)! < (p.updatedAt ?? 0)));
  for (const p of unsent(all, stamps)) assert.ok(await pushPicture(sb, p));
  for (const ids of stale(all, stamps)) all = putPictures(all, await fetchPictures(sb, ids));
  return all;
}

test("before the migration playlists sync as they did, and the picture stays on the device", async () => {
  const s = server({ pictures: false });
  const phone = await sync(s, setPicture([pl(A)], A, pic("AAAA"), 2000));
  assert.equal(phone[0].picture, pic("AAAA"));
  assert.equal(s.rows.get(A)?.name, "Mix");
  assert.equal(await pushPicture(s.sb, phone[0]), false);
  const pc = await sync(s, []);
  assert.equal(pc[0].name, "Mix");
  assert.equal(pc[0].picture, undefined);

  // The owner runs the migration. The picture chosen before reaches the other device without a new choice.
  s.columns.pictures = true;
  await sync(s, phone);
  assert.equal((await sync(s, pc))[0].picture, pic("AAAA"));
});

test("a changed and a removed picture reach the other device", async () => {
  const s = server({ pictures: true });
  let phone = await sync(s, setPicture([pl(A), pl(B)], A, pic("AAAA"), 2000));
  let pc = await sync(s, []);
  assert.equal(pc.find((p) => p.id === A)?.picture, pic("AAAA"));
  pc = await sync(s, setPicture(pc, A, pic("BBBB"), 3000));
  phone = await sync(s, phone);
  assert.equal(phone.find((p) => p.id === A)?.picture, pic("BBBB"));
  await sync(s, setPicture(phone, A, undefined, 4000));
  assert.equal(s.rows.get(A)?.picture, null);
  assert.equal((await sync(s, pc)).find((p) => p.id === A)?.picture, undefined);
});

test("an older app's edit and a stale copy leave the picture alone", async () => {
  const s = server({ pictures: true });
  const phone = await sync(s, setPicture([pl(A)], A, pic("AAAA"), 2000));
  // The same upsert as the one older apps send: no picture in it.
  await pushPlaylists(s.sb, [pl(A, { name: "Renamed", updatedAt: 5000 })]);
  assert.ok(!s.asked.some((line) => line.startsWith("POST") && line.includes("picture")));
  assert.equal(s.rows.get(A)?.picture, pic("AAAA"));
  const [mine] = await sync(s, phone);
  assert.deepEqual([mine.name, mine.picture], ["Renamed", pic("AAAA")]);
  // An app updated from such a version has the playlist, changed, without a picture.
  const [updated] = await sync(s, [pl(A, { name: "Offline edit", updatedAt: 9000 })]);
  assert.deepEqual([updated.name, updated.picture], ["Offline edit", pic("AAAA")]);
  assert.equal(s.rows.get(A)?.picture, pic("AAAA"));
  // A picture chosen earlier on a device that was offline does not replace a later one.
  assert.ok(await pushPicture(s.sb, pl(A, { picture: pic("OLDD"), pictureAt: 1500 })));
  assert.equal(s.rows.get(A)?.picture, pic("AAAA"));
});

test("a picture is loaded once, not on every pull", async () => {
  const s = server({ pictures: true });
  await sync(s, setPicture([pl(A)], A, pic("AAAA"), 2000));
  let pc = await sync(s, []);
  s.asked.length = 0;
  pc = await sync(s, pc);
  assert.deepEqual(s.asked.map((line) => /select=([\w,]+)/.exec(line)?.[1]), ["id,name,tracks,deleted,updated_at", "id,picture_at"]);
});

test("anything but a picture from the server counts as none", async () => {
  const s = server({ pictures: true });
  for (const picture of ["https://example.com/track.webp", "data:image/svg+xml;base64,AAAA", 7, null]) {
    s.rows.set(A, { id: A, name: "Mix", tracks: [], deleted: false, updated_at: "2026-01-01T00:00:00Z", picture, picture_at: "2026-01-02T00:00:00Z" });
    const [got] = await sync(s, []);
    assert.equal(got.picture, undefined);
    assert.equal(got.pictureAt, Date.parse("2026-01-02T00:00:00Z"));
  }
});

test("pictures load in small groups, and only for playlists that are still there", () => {
  const ids = Array.from({ length: 23 }, (_, i) => "id" + i);
  const stamps: Stamps = new Map(ids.map((id) => [id, 5]));
  const all = ids.map((id, i) => pl(id, { deleted: i === 0, pictureAt: i === 1 ? 5 : undefined }));
  assert.deepEqual(stale(all, stamps).map((group) => group.length), [4, 4, 4, 4, 4, 1]);
  assert.deepEqual(stale(all, null), []);
  assert.deepEqual(unsent([pl("not-an-id", { pictureAt: 9 }), pl(A, { pictureAt: 9 }), pl(B, { pictureAt: 5 })], new Map([[B, 5]])).map((p) => p.id), [A]);
  assert.deepEqual(unsent([pl(A, { pictureAt: 9 })], null), []);
});

test("a refused picture is an error, not a missing column", async () => {
  const fetch = async () => new Response(JSON.stringify({ code: "23514", message: "violates check constraint" }), { status: 400 });
  const sb = createClient("https://db.example", "key", { global: { fetch }, auth: { persistSession: false } });
  await assert.rejects(pushPicture(sb, pl(A, { picture: pic("AAAA"), pictureAt: 9 })), { code: "23514" });
  await assert.rejects(fetchStamps(sb), { code: "23514" });
});
