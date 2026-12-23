import { readFileSync } from "node:fs";
import { run } from "@tauri-apps/cli";
import { siteOrigin } from "../shared/lib/origin.ts";

const [, , cmd, ...args] = process.argv;
const dev = cmd === "dev";
// Read by the UI build (spa/vite.config.ts) and compiled into the shell (src/site.rs).
process.env.APP_URL = siteOrigin(process.env.APP_URL, dev);
const conf = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const patch = {
  version: process.env.APP_VERSION,
  // The signed files for in-app updates. Without both keys the build makes the installers only.
  bundle: { createUpdaterArtifacts: !!(conf.plugins.updater.pubkey && process.env.TAURI_SIGNING_PRIVATE_KEY) },
};
await run([cmd, "--config", JSON.stringify(patch), ...(dev ? ["--no-dev-server"] : []), ...args], "tauri");
