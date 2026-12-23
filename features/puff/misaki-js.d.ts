declare module "misaki-js" {
  export function fromUrl(base: string): (accent: "us" | "gb") => Promise<(text: string) => string>;
}
