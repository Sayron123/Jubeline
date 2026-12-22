import { run } from "@tauri-apps/cli";
import { siteOrigin } from "../shared/lib/origin.ts";

const [, , cmd, ...args] = process.argv;
const dev = cmd === "dev";
// Read by the UI build (spa/vite.config.ts) and compiled into the shell (src/site.rs).
process.env.APP_URL = siteOrigin(process.env.APP_URL, dev);
const patch = { version: process.env.APP_VERSION };
await run([cmd, "--config", JSON.stringify(patch), ...(dev ? ["--no-dev-server"] : []), ...args], "tauri");
