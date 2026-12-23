import type { Kind } from "../auth/keys.ts";
import type { Cfg } from "../settings/cfg.ts";

export type Choice = Pick<Cfg, "prov" | "amodel" | "url" | "model">;

export type Service = {
  name: string;
  url: string;
  model: string;
  key: Extract<Kind, "ai" | "anthropic">;
  needsKey: boolean;
  /** Which request format it takes. OpenAI's newer models refuse tools on /chat/completions, so it gets "responses". */
  format: "messages" | "responses" | "chat";
  voice: "direct" | "gemini" | "off";
  speechModel?: string;
};

export const PRESETS = [
  { label: "OpenAI", name: "OpenAI", url: "https://api.openai.com/v1", model: "", speechModel: "gpt-transcribe" },
  { label: "Groq", name: "Groq", url: "https://api.groq.com/openai/v1", model: "", speechModel: "whisper-large-v3-turbo" },
  { label: "OpenRouter", name: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "" },
  { label: "Ollama (this computer)", name: "Ollama", url: "http://localhost:11434/v1", model: "llama3.2" },
] as const;

function tidy(raw: string): string {
  try {
    return new URL(raw.trim()).href.replace(/\/+$/, "");
  } catch {
    return raw.trim();
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "your AI service";
  }
}

export function serviceOf(cfg: Choice): Service {
  if (cfg.prov === "anthropic")
    return {
      name: "Anthropic",
      url: "https://api.anthropic.com/v1",
      model: cfg.amodel,
      key: "anthropic",
      needsKey: true,
      format: "messages",
      voice: "gemini",
    };
  const url = tidy(cfg.url);
  const preset = PRESETS.find((p) => p.url === url);
  const speechModel = preset && "speechModel" in preset ? preset.speechModel : undefined;
  return {
    name: preset?.name ?? hostOf(url),
    url,
    model: cfg.model,
    key: "ai",
    needsKey: Boolean(preset) && preset?.name !== "Ollama",
    format: preset?.name === "OpenAI" ? "responses" : "chat",
    voice: speechModel ? "direct" : "off",
    speechModel,
  };
}

/** Why the microphone is off with this choice, or "" when it works. */
export function voiceOff(cfg: Choice): string {
  const { voice, name } = serviceOf(cfg);
  return voice === "off" ? `Voice input doesn’t work with ${name} yet. It works with Gemini, Anthropic, OpenAI and Groq.` : "";
}
