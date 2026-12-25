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

/** The app shows this many lines, and cuts longer ones (features/update/manifest.ts). */
const NOTES = 6;
const NOTE_LENGTH = 120;

/**
 * Reads what the update pop-up says is new: the short list right under the version's heading, before its first "###".
 *
 * @param changelog - the text of CHANGELOG.md.
 * @returns one line per point, without marks.
 * @throws when the list is missing, too long or not plain, so that no release goes out without it.
 */
export function news(changelog, version) {
  const all = changelog.split(/\r?\n/);
  const start = all.findIndex((line) => line.startsWith(`## ${version} `));
  if (start < 0) throw new Error(`CHANGELOG.md has no version ${version}.`);
  const rest = all.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("##"));
  const found = rest.slice(0, end < 0 ? undefined : end).filter((line) => line.startsWith("- ")).map((line) => line.slice(2).trim());
  if (!found.length || found.length > NOTES)
    throw new Error(`CHANGELOG.md needs 1 to ${NOTES} short points right under "## ${version}", for the update pop-up.`);
  for (const point of found)
    if (point.length > NOTE_LENGTH || /[*`[\]<>]/.test(point))
      throw new Error(`Keep this point under ${NOTE_LENGTH} characters and without marks: ${point}`);
  return found;
}

/**
 * Builds latest.json, which the installed apps read to find a newer version.
 *
 * @param dir - the folder with every release file and its .sig.
 * @param tag - the release tag, such as v1.2.3.
 * @param code - the APK's versionCode. Left out of the manifest when the release has no APK.
 * @param changelog - the text of CHANGELOG.md.
 */
export function manifest(dir, tag, code, pubkey, changelog) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error(`Not a release tag: ${tag}`);
  if (!Number.isSafeInteger(code) || code < 1) throw new Error("Invalid Android version code.");
  const version = tag.slice(1);
  const notes = news(changelog, version).join("\n");
  const platforms = {};
  for (const [platform, name] of Object.entries(FILES)) {
    const signature = readFileSync(join(dir, name + ".sig"), "utf8").trim();
    check(name, readFileSync(join(dir, name)), signature, pubkey, version);
    platforms[platform] = { signature, url: DOWNLOADS + tag + "/" + name };
  }
  const android = existsSync(join(dir, "jubeline.apk")) ? { code } : undefined;
  return { version, notes, pub_date: new Date().toISOString(), platforms, android };
}

// node manifest.mjs <folder> <tag> <Android version code>
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dir, tag, code] = process.argv.slice(2);
  const conf = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  const changelog = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
  const made = manifest(dir, tag, Number(code), conf.plugins.updater.pubkey, changelog);
  writeFileSync(join(dir, "latest.json"), JSON.stringify(made, null, 2) + "\n");
}
