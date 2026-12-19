// Serves the Rive runtime from our own site instead of a CDN.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/@rive-app/canvas/rive.wasm", "public/vendor/rive.wasm");
