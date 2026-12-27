/**
 * What an empty chat suggests, so people see what Puff can do. Each one is sent as it stands.
 * @param ai - without it, only what works as a simple command (basic.ts)
 * @param likes - whether the person liked any songs
 * @param next - whether another song comes after this one
 */
export function ideasFor({ ai, likes, next }: { ai: boolean; likes: boolean; next: boolean }): string[] {
  const skip = next ? ["Skip to the next song"] : [];
  if (!ai) return ["Play lofi music", ...skip, "Turn on shuffle", "Volume 40"];
  return ["Play something chill", "Make a playlist for studying", ...(likes ? ["Make a playlist from my likes"] : []), ...skip];
}
