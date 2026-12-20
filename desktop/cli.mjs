import { run } from "@tauri-apps/cli";
import { cfg } from "./cfg.mjs";

const [, , cmd, ...args] = process.argv;
const patch = cfg(process.env.APP_URL, process.env.APP_VERSION);
await run([cmd, "--config", JSON.stringify(patch), ...args], "tauri");
