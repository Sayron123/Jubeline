import { desktop, invoke } from "@/features/dev/bridge";
import { validKey } from "./key-format";

export type Kind = "gemini" | "youtube" | "ai" | "anthropic";
const name = (kind: Kind) => "jubeline:key:" + kind;

export async function readKey(kind: Kind): Promise<string> {
  if (desktop()) return invoke<string>("read_key", { kind });
  return localStorage.getItem(name(kind)) ?? "";
}

export async function writeKey(kind: Kind, raw: string): Promise<void> {
  const key = raw.trim();
  if (key && !validKey(key)) throw new Error("Check the API key format.");
  if (desktop()) return invoke("write_key", { kind, key });
  if (key) localStorage.setItem(name(kind), key);
  else localStorage.removeItem(name(kind));
}
