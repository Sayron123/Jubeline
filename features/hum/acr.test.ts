import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { acrConfig, identifyRequest, readAnswer, readUpTo, sign } from "./acr.ts";
import { MAX_WAV_BYTES, WAV_RATE, checkWav, toWav } from "./wav.ts";

const ACR = { host: "identify-eu-west-1.acrcloud.com", key: "test-access-key", secret: "test-access-secret" };
const tone = (seconds: number, loud = 8000) =>
  Int16Array.from({ length: Math.round(seconds * WAV_RATE) }, (_, i) => Math.round(Math.sin(i / 12) * loud));

test("the signature is the one ACRCloud's documented steps give", async () => {
  // openssl: printf 'POST\n/v1/identify\ntest-access-key\naudio\n1\n1700000000' | openssl dgst -sha1 -hmac test-access-secret -binary | base64
  assert.equal(await sign(ACR, "1700000000"), "Mg53J3jzxfq7QUv54h6/9j8aZ20=");
  const again = createHmac("sha1", ACR.secret).update(`POST\n/v1/identify\n${ACR.key}\naudio\n1\n1700000000`).digest("base64");
  assert.equal(await sign(ACR, "1700000000"), again);
});

test("the request has every field, and never the secret", async () => {
  const wav = toWav([tone(3)]);
  const { url, body } = await identifyRequest(ACR, wav, 1_700_000_000_900);
  assert.equal(url, "https://identify-eu-west-1.acrcloud.com/v1/identify");
  const sample = body.get("sample") as File;
  assert.deepEqual([sample.name, sample.type, sample.size], ["hum.wav", "audio/wav", wav.length]);
  body.delete("sample");
  const fields = Object.fromEntries(body as unknown as Iterable<[string, string]>);
  assert.deepEqual(fields, {
    sample_bytes: String(wav.length),
    access_key: ACR.key,
    data_type: "audio",
    signature_version: "1",
    signature: await sign(ACR, "1700000000"),
    timestamp: "1700000000",
  });
  assert.ok(!JSON.stringify(fields).includes(ACR.secret));
});

test("only a host of ACRCloud is accepted, and all three settings are needed", () => {
  const env = (host: string | undefined, key: string | undefined = "k", secret: string | undefined = "s") =>
    acrConfig({ ACRCLOUD_HOST: host, ACRCLOUD_ACCESS_KEY: key, ACRCLOUD_ACCESS_SECRET: secret });
  for (const host of ["identify-eu-west-1.acrcloud.com", " https://Identify-us-west-2.acrcloud.com/\n", "identify-cn-north-1.acrcloud.cn"])
    assert.match(env(host)?.host ?? "", /^identify-[a-z0-9-]+\.acrcloud\.(com|cn)$/);
  for (const host of [undefined, "", "acrcloud.com", "evil.test", "acrcloud.com.evil.test", "evilacrcloud.com", "x.evilacrcloud.com", "http://a.acrcloud.com", "a.acrcloud.com:8080", "a.acrcloud.com/x", "u@a.acrcloud.com", "evil.test/#.acrcloud.com", "evil.test?.acrcloud.com", "a.acrcloud.com\n.evil.test"])
    assert.equal(env(host), null, String(host));
  assert.equal(env(ACR.host, ""), null);
  assert.equal(env(ACR.host, "k", " "), null);
  assert.equal(acrConfig({}), null);
});

test("a recording must be the app's own WAV, not too long, and not silent", () => {
  const good = toWav([tone(2), tone(2)]);
  assert.equal(good.length, 44 + 4 * WAV_RATE * 2);
  assert.equal(checkWav(good), "ok");
  assert.equal(checkWav(toWav([tone(12)])), "ok");
  assert.equal(checkWav(toWav([tone(5, 0)])), "silent");
  assert.equal(checkWav(toWav([tone(1)])), "bad");
  assert.equal(checkWav(toWav([tone(14)])), "bad");
  assert.equal(checkWav(new Uint8Array(0)), "bad");
  assert.equal(checkWav(new Uint8Array(100_000).fill(77)), "bad");
  assert.equal(checkWav(good.slice(0, -1)), "bad");
  assert.equal(checkWav(good.slice(0, -2)), "bad"); // the header promises more
  for (const at of [0, 8, 20, 22, 24, 34, 40]) {
    const odd = good.slice();
    odd[at] ^= 1;
    assert.equal(checkWav(odd), "bad", `byte ${at}`);
  }
  assert.ok(MAX_WAV_BYTES < 500_000);
});

test("a body is never read past the limit", async () => {
  let sent = 0;
  let stopped = false;
  const endless = new ReadableStream<Uint8Array>({ pull: (c) => (sent++, c.enqueue(new Uint8Array(1000))), cancel: () => void (stopped = true) });
  assert.equal(await readUpTo(endless, 5000), null);
  assert.ok(sent < 10 && stopped);
  assert.equal((await readUpTo(null, 5))?.length, 0);
  assert.deepEqual([...((await readUpTo(new Response("abc").body, 3)) ?? [])], [97, 98, 99]);
});

const answer = (humming: unknown, code: unknown = 0) => ({ status: { code, msg: "x" }, metadata: { humming } });
const songs = (json: unknown) => {
  const a = readAnswer(json);
  assert.ok("songs" in a, JSON.stringify(a));
  return a.songs;
};

test("songs come best first, without doubles, five at most", () => {
  const item = (title: string, score: unknown, vid?: unknown) => ({ title, score, artists: [{ name: "Ann" }, { name: "Ben" }], acrid: "a", external_metadata: { youtube: { vid } } });
  assert.deepEqual(songs(answer([item("Low", "0.41"), item("Top", "0.88", "abcdefghi_1"), item("Mid", "0.67"), item("top", "0.5"), item("Same video", "0.6", "abcdefghi_1")])), [
    { title: "Top", artist: "Ann, Ben", match: "strong", video: "abcdefghi_1" },
    { title: "Mid", artist: "Ann, Ben", match: "good" },
    { title: "Low", artist: "Ann, Ben", match: "maybe" },
  ]);
  assert.equal(songs(answer(Array.from({ length: 30 }, (_, i) => item("Song " + i, 0.5)))).length, 5);
  assert.equal(songs(answer([item("Percent", 88)]))[0].match, "strong");
});

test("missing and strange fields never get through", () => {
  assert.deepEqual(songs(answer([null, 5, "x", [], {}, { title: "" }, { title: 5 }, { title: " \u0000 " }])), []);
  for (const odd of [undefined, null, "x", {}, 5]) assert.deepEqual(songs(answer(odd)), []);
  const [s] = songs(answer([{ title: "  A\u202E\n<b>B</b> ", score: "nope", artists: [{}, null, { name: 5 }], external_metadata: { youtube: { vid: "../../../x" } }, secret: "raw" }]));
  assert.deepEqual(s, { title: "A <b>B</b>", artist: "", match: "maybe" });
  const [long] = songs(answer([{ title: "😀".repeat(5000), artists: Array(500).fill({ name: "n".repeat(5000) }), score: Infinity }]));
  assert.ok([...long.title].length <= 150 && long.artist.length <= 120 && !/[\uD800-\uDBFF]$/.test(long.title));
  assert.deepEqual(songs(answer([{ title: "T", external_metadata: { youtube: [{ vid: "abcdefghi_1" }] } }]))[0].video, "abcdefghi_1");
});

test("ACRCloud's codes become our own", () => {
  assert.deepEqual(readAnswer({ status: { code: 1001 } }), { songs: [] });
  const failed = (code: unknown) => (readAnswer({ status: { code } }) as { failed: string }).failed;
  assert.equal(failed(2004), "quiet");
  assert.equal(failed(3003), "limit");
  assert.equal(failed(3015), "busy");
  for (const code of [3000, 3001, 3014, "0", null, {}, 1.5]) assert.equal(failed(code), "error");
  for (const json of [null, [], "x", {}, { status: null }]) assert.deepEqual(readAnswer(json), { failed: "error", code: -1 });
});
