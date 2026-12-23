import { isJson } from "./own-call.ts";
import type { Service } from "./services.ts";
import { TOOL_DECLARATIONS } from "./tools.ts";

export type ToolCall = { id: string; name: string; args: Record<string, unknown> | null };
export type ToolResult = { id: string; result: Record<string, unknown> };

export type Turn = {
  text: string;
  /** Use them only when `end` is "done": a cut-off turn can hold half a call. */
  calls: ToolCall[];
  end: "done" | "cut" | "refused";
  /** What to put back in the history for the next request, exactly as the service sent it. */
  keep: unknown[];
};

type Ask = { model: string; system: string; history: unknown[]; tools: boolean };

type Format = {
  path: string;
  body: (ask: Ask) => Record<string, unknown>;
  /** Null when the reply is not what the service documents. */
  read: (json: unknown) => Turn | null;
  results: (results: ToolResult[]) => unknown[];
};

const TOOLS = TOOL_DECLARATIONS.filter((tool) => tool.name !== "heard");

/** Thinking counts toward these limits. Claude's default model thinks unless told not to, and not every model can be told. */
const REPLY_TOKENS = 4096;
/** Lower, because Groq and OpenRouter reserve the whole limit against the person's quota or credit. */
const CHAT_REPLY_TOKENS = 2048;

const list = (v: unknown) => (Array.isArray(v) ? v.filter(isJson) : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

function parseArgs(raw: unknown): ToolCall["args"] {
  try {
    const args: unknown = JSON.parse(text(raw) || "{}");
    return isJson(args) ? args : null;
  } catch {
    return null;
  }
}

const messages: Format = {
  path: "/messages",
  body: ({ model, system, history, tools }) => ({
    model,
    max_tokens: REPLY_TOKENS,
    system,
    messages: history,
    ...(tools && {
      tools: TOOLS.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })),
    }),
  }),
  read(json) {
    if (!isJson(json) || !Array.isArray(json.content)) return null;
    const blocks = list(json.content);
    const stop = json.stop_reason;
    return {
      text: blocks.filter((b) => b.type === "text").map((b) => text(b.text)).join("").trim(),
      calls:
        stop === "tool_use"
          ? blocks
              .filter((b) => b.type === "tool_use")
              .map((b) => ({ id: text(b.id), name: text(b.name), args: isJson(b.input) ? b.input : null }))
          : [],
      end: stop === "refusal" ? "refused" : stop === "max_tokens" || stop === "model_context_window_exceeded" ? "cut" : "done",
      keep: [{ role: "assistant", content: json.content }],
    };
  },
  results: (results) => [
    {
      role: "user",
      content: results.map(({ id, result }) => ({
        type: "tool_result",
        tool_use_id: id,
        content: JSON.stringify(result),
        ...("error" in result && { is_error: true }),
      })),
    },
  ],
};

const responses: Format = {
  path: "/responses",
  body: ({ model, system, history, tools }) => ({
    model,
    max_output_tokens: REPLY_TOKENS,
    store: false,
    instructions: system,
    input: history,
    ...(tools && { tools: TOOLS.map((tool) => ({ type: "function", ...tool, strict: false })) }),
  }),
  read(json) {
    if (!isJson(json) || !Array.isArray(json.output) || json.status === "failed") return null;
    const items = list(json.output);
    const said = items.filter((i) => i.type === "message").flatMap((i) => list(i.content));
    const why = isJson(json.incomplete_details) ? json.incomplete_details.reason : undefined;
    const refused = why === "content_filter" || said.some((part) => part.type === "refusal");
    const cut = json.status === "incomplete";
    return {
      text: said.filter((part) => part.type === "output_text").map((part) => text(part.text)).join("").trim(),
      calls: items
        .filter((i) => i.type === "function_call")
        .map((i) => ({ id: text(i.call_id), name: text(i.name), args: parseArgs(i.arguments) })),
      end: refused ? "refused" : cut ? "cut" : "done",
      keep: json.output,
    };
  },
  results: (results) =>
    results.map(({ id, result }) => ({ type: "function_call_output", call_id: id, output: JSON.stringify(result) })),
};

const chat: Format = {
  path: "/chat/completions",
  body: ({ model, system, history, tools }) => ({
    model,
    max_tokens: CHAT_REPLY_TOKENS,
    stream: false,
    messages: [{ role: "system", content: system }, ...history],
    ...(tools && { tools: TOOLS.map((tool) => ({ type: "function", function: tool })) }),
  }),
  read(json) {
    const choice = isJson(json) ? list(json.choices)[0] : undefined;
    if (!choice || choice.error || !isJson(choice.message)) return null;
    const { content, refusal, tool_calls, reasoning_details } = choice.message;
    const refused = choice.finish_reason === "content_filter" || Boolean(refusal);
    const cut = choice.finish_reason === "length";
    return {
      text: text(content).trim(),
      calls: list(tool_calls).map((call) => {
        const fn = isJson(call.function) ? call.function : {};
        return { id: text(call.id), name: text(fn.name), args: parseArgs(fn.arguments) };
      }),
      end: refused ? "refused" : cut ? "cut" : "done",
      keep: [{ role: "assistant", content: content ?? "", tool_calls, ...(reasoning_details ? { reasoning_details } : {}) }],
    };
  },
  results: (results) => results.map(({ id, result }) => ({ role: "tool", tool_call_id: id, content: JSON.stringify(result) })),
};

export const FORMATS: Record<Service["format"], Format> = { messages, responses, chat };
