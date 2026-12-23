import { safeUrl } from "../settings/safe.ts";
import type { Service } from "./services.ts";

type Why =
  | "no_key"
  | "key"
  | "blocked"
  | "denied"
  | "limit"
  | "credit"
  | "model"
  | "tools"
  | "request"
  | "connect"
  | "timeout"
  | "busy"
  | "address";

const TEXT: Record<Why, (s: Service) => string> = {
  no_key: (s) => `Add your ${s.name} API key in Settings.`,
  key: (s) => `${s.name} didn’t accept your API key. Check it in Settings.`,
  blocked: (s) => `Your ${s.name} organization blocks requests sent straight from an app. Use a key from another one.`,
  denied: (s) => `${s.name} didn’t allow this request. Check what your key and account can use.`,
  limit: (s) => `You reached a ${s.name} limit. Wait a minute, then try again.`,
  credit: (s) => `Your ${s.name} credit or spending limit is used up. Check billing on its website.`,
  model: (s) => `${s.name} can’t find the model “${s.model}”. Check the model name in Settings.`,
  tools: (s) => `The model “${s.model}” can’t use Puff’s tools. Choose another model in Settings.`,
  request: (s) => `${s.name} couldn’t use this request. Check the model name in Settings.`,
  connect: (s) =>
    s.needsKey
      ? `I can’t connect to ${s.name}. Check your connection.`
      : `I can’t connect to ${s.name}. Check that it’s running, that it allows Jubeline, and its address in Settings.`,
  timeout: (s) => `${s.name} took too long to answer. Please try again.`,
  busy: (s) => `${s.name} had a short problem. Please try again.`,
  address: () => "Use HTTPS, or an address on this computer, for your AI service.",
};

/** An error whose message is written for the person and safe to show: never a key or a raw reply. */
export class PuffError extends Error {
  readonly why?: Why;
  constructor(message: string, why?: Why) {
    super(message);
    this.name = "PuffError";
    this.why = why;
  }
}

export const ownError = (service: Service, why: Why) => new PuffError(TEXT[why](service), why);

export const ATTEMPT_MS = 30_000;
export const BUDGET_MS = 60_000;
const MIN_TIME_TO_START_MS = 2_000;
const TRANSIENT_STATUS = new Set([408, 500, 502, 503, 504, 529]);
const STATUS_OF_TOOL_REFUSAL = new Set([400, 404, 422, 500, 501]);

type Json = Record<string, unknown>;
export const isJson = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Services word their errors differently. The text is only used to pick a reason, and is never shown. */
function reasonFor(status: number, body: unknown, service: Service): Why {
  const raw = isJson(body) ? body.error : undefined;
  const err = isJson(raw) ? raw : {};
  const code = [err.code, err.type].filter((v) => typeof v === "string").join(" ").toLowerCase();
  const said = String(typeof raw === "string" ? raw : (err.message ?? ""))
    .toLowerCase()
    .replaceAll(service.model.toLowerCase() || "\u0000", "");

  if (status === 401) return said.includes("cors requests") ? "blocked" : "key";
  if (status === 402 || (status === 400 && /credit balance|usage limits/.test(said))) return "credit";
  if (status === 429) return /credit|quota|spend|billing|usage_limit/.test(code) ? "credit" : "limit";
  if (code.includes("tool_use_failed")) return "busy";
  if (STATUS_OF_TOOL_REFUSAL.has(status) && /\b(tools?|function call(s|ing)?|tool_choice)\b/.test(said)) return "tools";
  if (status === 404 || /model_(not_found|decommissioned|terms_required)/.test(code)) return "model";
  if (status === 403) return "denied";
  if (status === 408) return "timeout";
  return status >= 500 ? "busy" : "request";
}

/** Some services answer 200 and put the failure in the body. */
function hiddenStatus(body: unknown): number | null {
  const err = isJson(body) && isJson(body.error) ? body.error : null;
  if (!err) return null;
  return typeof err.code === "number" && err.code >= 400 ? err.code : 502;
}

function headersFor(service: Service, key: string): Record<string, string> {
  if (service.format === "messages")
    return {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    };
  return key ? { authorization: "Bearer " + key } : {};
}

export type Net = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};
export type Post = (path: string, body: Json | FormData) => Promise<unknown>;

/**
 * Sends requests to the service the person chose, and nowhere else. A failure that may pass is tried once
 * more, while all requests together stay inside one time budget.
 * @throws PuffError with the reason, ready to show
 */
export function caller(service: Service, key: string, net: Net): Post {
  if (!safeUrl(service.url)) throw ownError(service, "address");
  if (service.needsKey && !key) throw ownError(service, "no_key");
  const now = net.now ?? Date.now;
  const wait = net.wait ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  const deadline = now() + BUDGET_MS;

  async function attempt(path: string, body: Json | FormData): Promise<{ json: unknown } | { why: Why; again: boolean }> {
    try {
      const form = body instanceof FormData;
      const res = await net.fetch(service.url + path, {
        method: "POST",
        headers: { ...(form ? {} : { "content-type": "application/json" }), ...headersFor(service, key) },
        body: form ? body : JSON.stringify(body),
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(Math.max(1, Math.min(ATTEMPT_MS, deadline - now()))),
      });
      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        if (res.ok) return { why: "busy", again: false };
      }
      const status = res.ok ? hiddenStatus(json) : res.status;
      if (status === null) return { json };
      const why = reasonFor(status, json, service);
      return { why, again: (why === "busy" || why === "timeout") && TRANSIENT_STATUS.has(status) };
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      return { why: name === "TimeoutError" || name === "AbortError" ? "timeout" : "connect", again: true };
    }
  }

  return async (path, body) => {
    if (deadline - now() < MIN_TIME_TO_START_MS) throw ownError(service, "timeout");
    const first = await attempt(path, body);
    if ("json" in first) return first.json;
    const delay = 500 + Math.random() * 500;
    if (!first.again || deadline - now() - delay < MIN_TIME_TO_START_MS) throw ownError(service, first.why);
    await wait(delay);
    const second = await attempt(path, body);
    if ("json" in second) return second.json;
    throw ownError(service, second.why);
  };
}
