import { useEffect, useState, type FormEvent } from "react";
import { Btn, Inp, Sel, Sw } from "@/shared/ui";
import { Pick } from "@/shared/ui/pick";
import { Link } from "@/shared/nav";
import { readKey, writeKey, type Kind } from "@/features/auth/keys";
import { desktop } from "@/features/dev/bridge";
import { localOk, testModel } from "@/features/puff/local";
import type { Cfg } from "./cfg";
import { Field } from "./field";
import { useCfg } from "./provider";
import { safeUrl } from "./safe";

const KEY_NAMES: Record<Kind, string> = { gemini: "Gemini", youtube: "YouTube", ai: "AI", anthropic: "Anthropic" };

function ApiKey({ kind }: { kind: Kind }) {
  const [stored, setStored] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState("");
  const name = KEY_NAMES[kind];

  useEffect(() => {
    readKey(kind)
      .then((key) => setStored(!!key))
      .catch(() => setMsg("Key storage is unavailable."))
      .finally(() => setBusy(false));
  }, [kind]);

  async function save(key: string) {
    if (key && !/^[-\w]{10,256}$/.test(key)) {
      setMsg("Enter 10 to 256 letters, numbers, underscores or hyphens.");
      return;
    }
    setBusy(true);
    try {
      await writeKey(kind, key);
      setStored(!!key);
      setValue("");
      setMsg(key ? "Saved on this device." : "Key removed.");
    } catch {
      setMsg("Couldn’t update this key. Check access to device storage.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        void save(value.trim());
      }}
    >
      <label className="pref-stack">
        {name} API key
        <Inp
          type="password"
          value={value}
          placeholder={stored ? "Saved · enter a replacement" : kind === "ai" || kind === "anthropic" ? "Paste your key" : "Use shared limits"}
          autoComplete="off"
          spellCheck={false}
          required
          maxLength={256}
          onChange={(ev) => setValue(ev.target.value)}
        />
      </label>
      <div className="pref-actions">
        <Btn type="submit" disabled={busy || !value.trim()}>
          Save {name} key
        </Btn>
        {stored && (
          <Btn disabled={busy} onClick={() => save("")}>
            Remove {name} key
          </Btn>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </form>
  );
}

const PRESETS = [
  { name: "OpenAI", url: "https://api.openai.com/v1", model: "" },
  { name: "Groq", url: "https://api.groq.com/openai/v1", model: "" },
  { name: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "" },
  { name: "Ollama (this computer)", url: "http://localhost:11434/v1", model: "llama3.2" },
];

function Endpoint({ local = false }: { local?: boolean }) {
  const { cfg, setCfg } = useCfg();
  const [url, setUrl] = useState(local ? cfg.url : cfg.tts);
  const [model, setModel] = useState(cfg.model);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const link = url.trim();
    if ((local || link) && !safeUrl(link)) {
      setMsg("Use HTTPS or loopback HTTP. Omit credentials, query strings and fragments.");
      return;
    }
    if (local && !model.trim()) {
      setMsg("Enter a model name.");
      return;
    }
    const patch = local ? { url: link, model: model.trim() } : { tts: link };
    if ((ev.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "test") {
      setBusy(true);
      setMsg("Testing connection…");
      try {
        setMsg(await testModel({ ...cfg, ...patch }));
      } catch {
        setMsg("Couldn’t connect. Check the server address, model and CORS settings.");
      } finally {
        setBusy(false);
      }
      return;
    }
    setCfg(patch);
    setMsg(link ? "Saved on this device." : "Using your system voice selection.");
  }

  return (
    <form onSubmit={submit}>
      {local && (
        <label className="pref-stack">
          Service
          <Sel
            value=""
            onChange={(ev) => {
              const hit = PRESETS.find((p) => p.url === ev.target.value);
              if (!hit) return;
              setUrl(hit.url);
              setModel(hit.model);
              setMsg("");
            }}
          >
            <option value="">Pick a service…</option>
            {PRESETS.map((p) => (
              <option key={p.url} value={p.url}>
                {p.name}
              </option>
            ))}
          </Sel>
        </label>
      )}
      <label className="pref-stack">
        {local ? "Base URL" : "Custom text-to-speech URL"}
        <Inp
          type="url"
          autoComplete="off"
          maxLength={512}
          required={local}
          value={url}
          placeholder="https://"
          onChange={(ev) => {
            setUrl(ev.target.value);
            setMsg("");
          }}
        />
      </label>
      {local && (
        <label className="pref-stack">
          Model
          <Inp
            value={model}
            required
            maxLength={128}
            onChange={(ev) => {
              setModel(ev.target.value);
              setMsg("");
            }}
          />
        </label>
      )}
      <small>
        {local
          ? "Puff sends text to this service and turns off voice input. Type the model name from your provider. Testing sends “Reply with OK”."
          : "Puff sends text and language as JSON and receives audio. Leave blank to use your voice selection."}
      </small>
      <div className="pref-actions">
        <Btn type="submit" disabled={busy}>
          Save {local ? "service" : "speech URL"}
        </Btn>
        {local && (
          <Btn type="submit" value="test" disabled={busy}>
            Test connection
          </Btn>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </form>
  );
}

function Model() {
  const { cfg, setCfg } = useCfg();
  const [model, setModel] = useState(cfg.amodel);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const name = model.trim();
    if (!/^[\w.-]{3,80}$/.test(name)) {
      setMsg("Enter a model name such as claude-haiku-5-5.");
      return;
    }
    if ((ev.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "test") {
      setBusy(true);
      setMsg("Testing connection…");
      try {
        setMsg(await testModel({ ...cfg, amodel: name }));
      } catch (err) {
        setMsg(err instanceof Error && err.message.startsWith("Add your") ? err.message : "Couldn’t connect. Check the key and model name.");
      } finally {
        setBusy(false);
      }
      return;
    }
    setCfg({ amodel: name });
    setMsg("Saved on this device.");
  }

  return (
    <form onSubmit={submit}>
      <label className="pref-stack">
        Model
        <Inp
          value={model}
          required
          maxLength={80}
          onChange={(ev) => {
            setModel(ev.target.value);
            setMsg("");
          }}
        />
      </label>
      <small>Puff sends text and player context to Anthropic. Voice input is off with this provider.</small>
      <div className="pref-actions">
        <Btn type="submit" disabled={busy}>
          Save model
        </Btn>
        <Btn type="submit" value="test" disabled={busy}>
          Test connection
        </Btn>
      </div>
      {msg && <small role="status">{msg}</small>}
    </form>
  );
}

export default function Ai() {
  const { cfg, setCfg } = useCfg();
  const provider = cfg.local && localOk() ? cfg.prov : "gemini";
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const list = () => setVoices(speech.getVoices());
    list();
    speech.addEventListener("voiceschanged", list);
    return () => speech.removeEventListener("voiceschanged", list);
  }, []);

  return (
    <>
      <h3>Puff</h3>
      <Field name="Puff" hint="Mascot and chat">
        <Sw checked={cfg.puff} onChange={(ev) => setCfg({ puff: ev.target.checked })} />
      </Field>
      <Field name="AI replies" hint="Off keeps simple commands only">
        <Sw checked={cfg.ai} onChange={(ev) => setCfg({ ai: ev.target.checked })} />
      </Field>
      <Field name="Tone">
        <Sel value={cfg.tone} onChange={(ev) => setCfg({ tone: ev.target.value as Cfg["tone"] })}>
          <option value="friendly">Friendly</option>
          <option value="short">Short</option>
          <option value="playful">Playful</option>
          <option value="plain">Plain</option>
        </Sel>
      </Field>
      <Field name="System voice">
        <Sel value={cfg.voice} onChange={(ev) => setCfg({ voice: ev.target.value })}>
          <option value="">Off</option>
          {cfg.voice && !voices.some((voice) => voice.voiceURI === cfg.voice) && (
            <option disabled value={cfg.voice}>
              Unavailable voice
            </option>
          )}
          {voices.map((voice, i) => (
            <option key={voice.voiceURI + i} value={voice.voiceURI}>
              {voice.name} · {voice.lang}
            </option>
          ))}
        </Sel>
      </Field>
      <Endpoint />
      <h3>AI API key</h3>
      <small>
        Your own keys use your provider’s quota and skip the shared limits. They stay in{" "}
        {desktop() ? "the operating system’s secure store" : "this browser’s local storage"}. Use HTTPS and remove them
        before sharing this device.
      </small>
      <div>
        <Link className="btn" href="/docs/keys" target="_blank" rel="noopener">
          How to get your API keys
        </Link>
      </div>
      <div className="pref-field">
        <span>AI provider</span>
        <Pick
          label="AI provider"
          value={provider}
          onChange={(id) => setCfg(id === "gemini" ? { local: false } : { local: true, prov: id })}
          options={[
            { id: "gemini", name: "Gemini" },
            ...(localOk()
              ? [
                  { id: "anthropic" as const, name: "Anthropic" },
                  { id: "compat" as const, name: "OpenAI, Groq, OpenRouter or Ollama" },
                ]
              : []),
          ]}
        />
      </div>
      {provider === "anthropic" ? (
        <>
          <ApiKey kind="anthropic" />
          <Model />
        </>
      ) : provider === "compat" ? (
        <>
          <ApiKey kind="ai" />
          <Endpoint local />
        </>
      ) : (
        <ApiKey kind="gemini" />
      )}
      <h3>YouTube API key</h3>
      <ApiKey kind="youtube" />
    </>
  );
}
