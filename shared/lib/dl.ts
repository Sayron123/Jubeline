import { osOf, type Os } from "./device.ts";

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

const SYSTEM: Partial<Record<Os, System>> = { iPhone: "ios", iPad: "ios", Android: "android", Windows: "windows", Mac: "macos" };

export function detect(ua: string, touch: number): System | null {
  const os = osOf(ua, touch);
  return (os && SYSTEM[os]) ?? null;
}
