// Sends a short audio clip to /api/puff and prints what Puff heard and did.
//   node scripts/voice-test.mjs clip.webm [http://localhost:3000]
// Make a test clip with: ffmpeg -f lavfi -i "sine=frequency=440:duration=2" -c:a libopus clip.webm
// (a tone only checks that audio reaches Gemini; say a real request into the mic button for the full test)
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const [file, base = "http://localhost:3000"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: node scripts/voice-test.mjs <clip.webm|ogg|mp4|mp3|wav> [baseUrl]");
  process.exit(1);
}
const mimes = { ".webm": "audio/webm", ".ogg": "audio/ogg", ".mp4": "audio/mp4", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav" };
const mime = mimes[extname(file).toLowerCase()];
if (!mime) {
  console.error("Use a .webm, .ogg, .mp4, .mp3 or .wav file.");
  process.exit(1);
}
const data = (await readFile(file)).toString("base64");
console.log(`Sending ${file} (${Math.round(data.length / 1024)} KB base64) to ${base}/api/puff`);

const res = await fetch(`${base}/api/puff`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    audio: { mime, data },
    ai: true,
    context: { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" },
  }),
});
const body = await res.json();
console.log(`HTTP ${res.status}`);
console.log(JSON.stringify(body, null, 2));
process.exit(res.ok && body.mode === "ai" ? 0 : 2);
