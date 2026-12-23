import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DOWNLOADS = "https://github.com/Sayron123/Jubeline/releases/download/";

/**
 * The file each kind of install updates with. The Windows names carry the installer type, and there is no plain
 * "windows-x86_64" on purpose: an EXE install must never get the MSI, or the other way round.
 */
export const FILES = {
  "windows-x86_64-nsis": "jubeline.exe",
  "windows-x86_64-msi": "jubeline.msi",
  "darwin-aarch64": "jubeline-arm64.app.tar.gz",
  "darwin-x86_64": "jubeline-x64.app.tar.gz",
};

/** The lines of a minisign key or signature, which Tauri wraps in base64 once more. */
const lines = (text) => Buffer.from(text, "base64").toString("utf8").split(/\r?\n/);

/**
 * Checks a file as the installed apps will, so that a release they would refuse is never published.
 *
 * @param pubkey - `plugins.updater.pubkey` from tauri.conf.json.
 * @param signature - the contents of the file's .sig.
 * @throws with the reason when the key, the file or the version doesn't match.
 */
export function check(name, data, signature, pubkey, version) {
  const key = Buffer.from(lines(pubkey)[1] ?? "", "base64"); // "Ed", key id (8), Ed25519 key (32)
  const [, sig64 = "", comment = "", whole64 = ""] = lines(signature);
  const sig = Buffer.from(sig64, "base64"); // "ED", key id (8), signature of the file's BLAKE2b hash (64)
  if (key.length !== 42) throw new Error("The public key in tauri.conf.json is not valid.");
  if (sig.length !== 74 || sig.toString("latin1", 0, 2) !== "ED") throw new Error(`${name}: the signature is not valid.`);
  if (!key.subarray(2, 10).equals(sig.subarray(2, 10)))
    throw new Error(`${name}: signed with another key. TAURI_SIGNING_PRIVATE_KEY and the public key in tauri.conf.json must be a pair.`);
  const x = key.subarray(10).toString("base64url");
  const pub = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  const trusted = comment.replace(/^trusted comment: /, "");
  if (
    !verify(null, createHash("blake2b512").update(data).digest(), pub, sig.subarray(10)) ||
    !verify(null, Buffer.concat([sig.subarray(10), Buffer.from(trusted)]), pub, Buffer.from(whole64, "base64"))
  )
    throw new Error(`${name}: the signature does not match the file.`);
  const signed = trusted.split("\t").find((part) => part.startsWith("version:"))?.slice(8);
  if (signed !== version) throw new Error(`${name}: signed for version ${signed}, not ${version}.`);
}

/**
 * Builds latest.json, which the installed apps read to find a newer version.
 *
 * @param dir - the folder with every release file and its .sig.
 * @param tag - the release tag, such as v1.2.3.
 * @param code - the APK's versionCode. Left out of the manifest when the release has no APK.
 */
export function manifest(dir, tag, code, pubkey) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error(`Not a release tag: ${tag}`);
  if (!Number.isSafeInteger(code) || code < 1) throw new Error("Invalid Android version code.");
  const version = tag.slice(1);
  const platforms = {};
  for (const [platform, name] of Object.entries(FILES)) {
    const signature = readFileSync(join(dir, name + ".sig"), "utf8").trim();
    check(name, readFileSync(join(dir, name)), signature, pubkey, version);
    platforms[platform] = { signature, url: DOWNLOADS + tag + "/" + name };
  }
  const android = existsSync(join(dir, "jubeline.apk")) ? { code } : undefined;
  return { version, pub_date: new Date().toISOString(), platforms, android };
}

// node manifest.mjs <folder> <tag> <Android version code>
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dir, tag, code] = process.argv.slice(2);
  const conf = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  const made = manifest(dir, tag, Number(code), conf.plugins.updater.pubkey);
  writeFileSync(join(dir, "latest.json"), JSON.stringify(made, null, 2) + "\n");
}
