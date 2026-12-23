import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { FILES, manifest } from "./manifest.mjs";
import { readManifest } from "../features/update/manifest.ts";

/** A key pair in Tauri's format, made up for one test. */
function maker(id = "12345678") {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const wrap = (...text) => Buffer.from(text.join("\n") + "\n").toString("base64");
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url");
  return {
    pubkey: wrap("untrusted comment: test", Buffer.concat([Buffer.from("Ed" + id), raw]).toString("base64")),
    sign(data, version) {
      const sig = sign(null, createHash("blake2b512").update(data).digest(), privateKey);
      const comment = `timestamp:1\tfile:x\tversion:${version}`;
      const whole = sign(null, Buffer.concat([sig, Buffer.from(comment)]), privateKey);
      const first = Buffer.concat([Buffer.from("ED" + id), sig]).toString("base64");
      return wrap("untrusted comment: test", first, "trusted comment: " + comment, whole.toString("base64"));
    },
  };
}

function release(ctx, key, version = "1.2.3") {
  const dir = mkdtempSync(join(tmpdir(), "jubeline-"));
  ctx.after(() => rmSync(dir, { recursive: true }));
  for (const name of Object.values(FILES)) {
    writeFileSync(join(dir, name), name);
    writeFileSync(join(dir, name + ".sig"), key.sign(name, version));
  }
  return dir;
}

test("the manifest holds each signature's contents and a fixed address for every platform", (ctx) => {
  const key = maker();
  const dir = release(ctx, key);
  writeFileSync(join(dir, "jubeline.apk"), "apk");
  const made = manifest(dir, "v1.2.3", 57, key.pubkey);
  assert.equal(made.version, "1.2.3");
  assert.deepEqual(Object.keys(made.platforms), [
    "windows-x86_64-nsis", "windows-x86_64-msi", "darwin-aarch64", "darwin-x86_64",
  ]);
  for (const [platform, { url, signature }] of Object.entries(made.platforms)) {
    assert.equal(url, "https://github.com/Sayron123/Jubeline/releases/download/v1.2.3/" + FILES[platform]);
    assert.match(Buffer.from(signature, "base64").toString(), /version:1\.2\.3/);
  }
  assert.deepEqual(readManifest(JSON.stringify(made)), { version: "1.2.3", code: 57 });
});

test("a release without an APK offers Android nothing", (ctx) => {
  const key = maker();
  assert.equal(readManifest(JSON.stringify(manifest(release(ctx, key), "v1.2.3", 57, key.pubkey))), null);
});

test("a release the installed apps would refuse is not published", (ctx) => {
  const key = maker();
  const dir = release(ctx, key);
  assert.throws(() => manifest(dir, "v1.2.4", 57, key.pubkey), /signed for version 1\.2\.3/);
  assert.throws(() => manifest(dir, "v1.2.3", 57, maker("87654321").pubkey), /another key/);
  assert.throws(() => manifest(dir, "v1.2.3", 57, maker().pubkey), /does not match/);
  assert.throws(() => manifest(dir, "v1.2.3", 57, ""), /public key/);
  assert.throws(() => manifest(dir, "nightly", 57, key.pubkey), /release tag/);
  writeFileSync(join(dir, "jubeline.msi"), "changed");
  assert.throws(() => manifest(dir, "v1.2.3", 57, key.pubkey), /jubeline\.msi.*does not match/);
  rmSync(join(dir, "jubeline.exe.sig"));
  assert.throws(() => manifest(dir, "v1.2.3", 57, key.pubkey), /jubeline\.exe\.sig/);
});
