export const repo = "https://github.com/Sayron123/Jubeline";
export const latest = repo + "/releases/latest";

const base = latest + "/download/jubeline";
export const dl = {
  exe: base + ".exe",
  msi: base + ".msi",
  arm: base + "-arm64.dmg",
  intel: base + "-x64.dmg",
  apk: base + ".apk",
};

export const image = "ghcr.io/sayron123/jubeline:latest";
export const run = "docker run -p 3000:3000 --env-file .env " + image;
export const compose = `services:
  jubeline:
    image: ${image}
    ports:
      - "3000:3000"
    env_file: .env`;

export const systems = {
  windows: "Windows",
  macos: "macOS",
  ios: "iOS",
  android: "Android",
  docker: "Docker",
};

export type System = keyof typeof systems;
export const platforms = Object.keys(systems) as System[];

export function detect(ua: string, touch: number): System | null {
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Windows/.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "macos";
  return null;
}
