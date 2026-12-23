// Serves third-party runtime files from our own site instead of a CDN.
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import engine from "../features/puff/kokoro-engine.json" with { type: "json" };

const copy = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
};

copy("node_modules/@rive-app/canvas/rive.wasm", "public/vendor/rive.wasm");

rmSync("public/vendor/kokoro", { recursive: true, force: true });
for (const name of Object.keys(engine.files)) {
  const from = name.startsWith("g2p/") ? "misaki-js/data/" + name.slice(4) : "onnxruntime-web/dist/" + name;
  copy("node_modules/" + from, `public/vendor/kokoro/${engine.version}/${name}`);
}
for (const name of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md", "licenses/spacy.txt"])
  copy("node_modules/misaki-js/" + name, "public/vendor/kokoro/misaki-js/" + name);
