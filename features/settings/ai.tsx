import { useCallback, useId, useState, type FormEvent } from "react";
import { Btn, Chip, Inp, Sw } from "@/shared/ui";
import { Link } from "@/shared/nav";
import { KEY_HELP, validKey } from "@/features/auth/key-format";
import { readKey, writeKey, type Kind } from "@/features/auth/keys";
import { desktop } from "@/features/dev/bridge";
import { localOk, testModel } from "@/features/puff/local";
import { api } from "@/shared/lib/site";
import { Choice, Field } from "./field";
import { keyNote, keyStatus, type Found } from "./key-status";
import { useCfg } from "./provider";
import { safeUrl } from "./safe";

const KEY_NAMES: Record<Kind, string> = { gemini: "Gemini", youtube: "YouTube", ai: "AI", anthropic: "Anthropic" };

/** @param stored - whether this device has a key, undefined while checking, null when storage can't be read */
function ApiKey({ kind, stored, onStored }: { kind: Kind; stored: Found; onStored: (stored: boolean) => void }) {
  const [value, setValue] = useState("");
  const [saving, setBusy] = useState(false);
  const [shown, setMsg] = useState("");
  const name = KEY_NAMES[kind];
  const busy = saving || stored === undefined;
  const msg = shown || (stored === null ? "Key storage is unavailable." : "");

  async function save(key: string) {
    if (key && !validKey(key)) {
      setMsg(KEY_HELP);
      return;
    }
    setBusy(true);
    try {
      await writeKey(kind, key);
      onStored(!!key);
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
          placeholder={stored ? "Saved · enter a replacement" : "Paste your key"}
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

/** The same steps as content/docs/keys.md, next to the field they are for. */
function YouTubeGuide() {
  const site = (path: string, text: string) => (
    <a href={"https://console.cloud.google.com/" + path} target="_blank" rel="noopener">
      {text}
    </a>
  );
  return (
    <details className="pref-guide">
      <summary>How to get a YouTube key</summary>
      <ol>
        <li>Open {site("projectcreate", "Google Cloud")}, sign in and create a project.</li>
        <li>Open {site("apis/library/youtube.googleapis.com", "YouTube Data API v3")} and select Enable.</li>
        <li>Open {site("apis/credentials", "Credentials")}, then select Create credentials and API key.</li>
        <li>Restrict the key to YouTube Data API v3, so it can’t be used for anything else.</li>
        <li>Copy the key, paste it below and select Save YouTube key.</li>
      </ol>
      <small>
        By default, Google gives your project 100 searches a day, plus 10,000 units for playlist and video links. A video
        link uses 1 unit and a playlist uses up to 4.
      </small>
    </details>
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
  const preset = PRESETS.find((p) => p.url === url.trim());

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
        <Choice
          name="Service"
          value={preset?.url ?? ""}
          onChange={(id) => {
            const hit = PRESETS.find((p) => p.url === id);
            if (!hit) return;
            setUrl(hit.url);
            setModel(hit.model);
            setMsg("");
          }}
          options={[
            ...(preset ? [] : [{ id: "", name: "Other", disabled: true }]),
            ...PRESETS.map((p) => ({ id: p.url, name: p.name })),
          ]}
        />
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

const TONES = [
  { id: "friendly", name: "Friendly" },
  { id: "short", name: "Short" },
  { id: "playful", name: "Playful" },
  { id: "plain", name: "Plain" },
] as const;

const PROVIDERS = {
  gemini: { name: "Gemini", key: "gemini" },
  anthropic: { name: "Anthropic", key: "anthropic" },
  compat: { name: "OpenAI, Groq, OpenRouter or Ollama", key: "ai" },
} as const;
type Provider = keyof typeof PROVIDERS;

export default function Ai() {
  const { cfg, setCfg } = useCfg();
  const provider: Provider = cfg.local && localOk() ? cfg.prov : "gemini";
  const { name: aiName, key: aiKey } = PROVIDERS[provider];
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const why = useId();
  /** Keys saved on this device. */
  const [own, setOwn] = useState<Partial<Record<Kind, Found>>>({});
  /** Keys the server has. Undefined while checking, null when the server didn't say. */
  const [built, setBuilt] = useState<{ youtube: boolean; gemini: boolean } | null>();

  /** Browsers load their voices late, so this keeps the list current while the tab is open. */
  const watchVoices = useCallback(() => {
    const speech = window.speechSynthesis;
    // Some browsers list one voice twice, and the dropdown needs unique ids.
    const list = () => setVoices([...new Map(speech.getVoices().map((v) => [v.voiceURI, v])).values()]);
    if (speech) list();
    speech?.addEventListener("voiceschanged", list);
    return () => speech?.removeEventListener("voiceschanged", list);
  }, []);

  const checkServer = useCallback(() => {
    let live = true;
    api("/api/health", { signal: AbortSignal.timeout(8000) })
      .then((res) => res.json())
      .then(({ keys }) => (typeof keys?.youtube === "boolean" && typeof keys.gemini === "boolean" ? keys : null))
      .catch(() => null)
      .then((keys) => live && setBuilt(keys));
    return () => {
      live = false;
    };
  }, []);

  /** Runs again when the provider changes. Reads only the keys in use, as a desktop system may ask before each one. */
  const checkDevice = useCallback(() => {
    let live = true;
    for (const kind of ["youtube", aiKey] as const)
      readKey(kind).then(
        (key) => live && setOwn((prev) => ({ ...prev, [kind]: !!key })),
        () => live && setOwn((prev) => ({ ...prev, [kind]: null })),
      );
    return () => {
      live = false;
    };
  }, [aiKey]);

  const keep = (kind: Kind) => (stored: boolean) => setOwn((prev) => ({ ...prev, [kind]: stored }));

  return (
    <>
      <h3 ref={watchVoices}>Puff</h3>
      <Field name="Puff" hint="Mascot and chat">
        <Sw checked={cfg.puff} onChange={(ev) => setCfg({ puff: ev.target.checked })} />
      </Field>
      {/* Puff is the parent: with it off, everything below is off and disabled, and the saved choices wait. */}
      <fieldset className="pref-group" disabled={!cfg.puff} aria-describedby={cfg.puff ? undefined : why}>
        <legend>Puff’s replies and voice</legend>
        {!cfg.puff && (
          <small id={why} className="pref-why">
            Puff is off, so these are off too. Turn Puff on to change them. Your choices are kept.
          </small>
        )}
        <Field name="AI replies" hint="Off keeps simple commands only">
          <Sw checked={cfg.puff && cfg.ai} onChange={(ev) => setCfg({ ai: ev.target.checked })} />
        </Field>
        <Choice name="Tone" value={cfg.tone} onChange={(tone) => setCfg({ tone })} options={[...TONES]} />
        <Choice
          name="System voice"
          value={cfg.puff ? cfg.voice : ""}
          onChange={(voice) => setCfg({ voice })}
          options={[
            { id: "", name: "Off" },
            ...(cfg.puff && cfg.voice && !voices.some((v) => v.voiceURI === cfg.voice)
              ? [{ id: cfg.voice, name: "Unavailable voice", disabled: true }]
              : []),
            ...voices.map((v) => ({ id: v.voiceURI, name: `${v.name} · ${v.lang}` })),
          ]}
        />
        <Endpoint />
      </fieldset>
      <h3 ref={checkServer}>API keys</h3>
      <small ref={checkDevice} role="status">
        {keyNote(built)}
      </small>
      <div className="pref-field">
        <span>
          YouTube<small>Search and playlists</small>
        </span>
        <Chip>{keyStatus(own.youtube, built && built.youtube)}</Chip>
      </div>
      <div className="pref-field">
        <span>
          {aiName}
          <small>Puff’s AI replies</small>
        </span>
        <Chip>
          {cfg.puff && cfg.ai ? keyStatus(own[aiKey], provider === "gemini" ? built && built.gemini : false) : "AI replies off"}
        </Chip>
      </div>
      <details className="pref-more">
        <summary>Use your own keys (optional)</summary>
        <p className="pref-lead">Your own key uses your quota with the provider, so Jubeline’s shared daily limits don’t apply.</p>
        <small>
          Keys stay in {desktop() ? "the operating system’s secure store" : "this browser’s local storage"} and need
          HTTPS. Remove them before you share this device.{" "}
          <Link href="/docs/keys" target="_blank" rel="noopener">
            Help with all API keys
          </Link>
        </small>
        <YouTubeGuide />
        <ApiKey kind="youtube" stored={own.youtube} onStored={keep("youtube")} />
        <Choice
          name="AI provider"
          value={provider}
          onChange={(id) => setCfg(id === "gemini" ? { local: false } : { local: true, prov: id })}
          options={(localOk() ? (["gemini", "anthropic", "compat"] as const) : (["gemini"] as const)).map((id) => ({
            id: id as Provider,
            name: PROVIDERS[id].name,
          }))}
        />
        <ApiKey key={aiKey} kind={aiKey} stored={own[aiKey]} onStored={keep(aiKey)} />
        {provider === "anthropic" && <Model />}
        {provider === "compat" && <Endpoint local />}
      </details>
    </>
  );
}
