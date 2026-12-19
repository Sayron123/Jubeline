"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACCESSORIES,
  COLORS,
  DEFAULT_PREFS,
  clearUpload,
  loadManifest,
  loadPrefs,
  loadUpload,
  savePrefs,
  saveUpload,
  type MascotPrefs,
  type MascotState,
  type SkinRef,
} from "@/lib/mascot";
import PuffSvg from "./PuffSvg";
import RiveSkin from "./RiveSkin";
import SpriteSkin from "./SpriteSkin";

type Rive = Extract<SkinRef, { kind: "rive" }>;

// Floating mascot: drag it anywhere, open the menu to change it.
export default function Mascot({ state }: { state: MascotState }) {
  const [prefs, setPrefs] = useState<MascotPrefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);
  const [manifest, setManifest] = useState<Rive[]>([]);
  const [upload, setUpload] = useState<{ buf: ArrayBuffer; name: string } | null>(null);
  const [broken, setBroken] = useState<string | null>(null); // skin id that failed to load
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState("");
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPrefs(loadPrefs());
    setReady(true);
    loadManifest().then(setManifest);
    loadUpload().then(setUpload);
  }, []);

  useEffect(() => {
    if (ready) savePrefs(prefs);
  }, [ready, prefs]);

  const set = useCallback((patch: Partial<MascotPrefs>) => setPrefs((p) => ({ ...p, ...patch })), []);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.riv$/i.test(file.name)) return setMsg("Pick a .riv file.");
    if (file.size > 5 * 1024 * 1024) return setMsg("That file is over 5 MB.");
    const buf = await file.arrayBuffer();
    await saveUpload(buf, file.name);
    setUpload({ buf, name: file.name });
    setBroken(null);
    setMsg("");
    set({ skin: "upload" });
  };

  const removeUpload = async () => {
    await clearUpload();
    setUpload(null);
    if (prefs.skin === "upload") set({ skin: "puff" });
  };

  // ---- drag ----------------------------------------------------------------
  const onDown = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    const x = Math.min(window.innerWidth - prefs.size, Math.max(0, e.clientX - d.dx));
    const y = Math.min(window.innerHeight - prefs.size, Math.max(0, e.clientY - d.dy));
    set({ x, y });
  };
  const onUp = () => {
    drag.current = null;
  };

  if (!ready) return null;

  const skin = prefs.skin;
  const useKit = skin === "kit" && broken !== "kit";
  const chosen = manifest.find((s) => s.id === skin);
  const usingRive = skin !== "puff" && skin !== "kit" && broken !== skin && ((skin === "upload" && upload) || chosen);

  const pos =
    prefs.x === null || prefs.y === null
      ? { right: 16, bottom: 16 }
      : { left: Math.min(prefs.x, Math.max(0, (typeof window === "undefined" ? 9999 : window.innerWidth) - prefs.size)), top: prefs.y };

  if (!prefs.visible) {
    return (
      <button type="button" className="mascot-show" onClick={() => set({ visible: true })}>
        Show Puff
      </button>
    );
  }

  return (
    <div className="mascot" ref={box} style={{ ...pos, width: prefs.size }}>
      <div
        className="mascot-body"
        style={{ height: prefs.size }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={() => set({ x: null, y: null })}
        title="Drag to move, double-click to reset"
      >
        {useKit ? (
          <SpriteSkin
            state={state}
            headphones={prefs.headphones}
            onError={() => {
              setBroken("kit");
              setMsg("Puff images could not load. Showing the simple Puff.");
            }}
          />
        ) : usingRive ? (
          <RiveSkin
            key={skin + (upload?.name ?? "")}
            {...(skin === "upload" ? { buffer: upload!.buf } : { src: chosen!.src })}
            state={state}
            onError={() => {
              setBroken(skin);
              setMsg("That mascot file could not load. Showing Puff.");
            }}
          />
        ) : (
          <PuffSvg state={state} color={prefs.color} accessory={prefs.accessory} />
        )}
      </div>

      <button type="button" className="mascot-gear" aria-expanded={menu} aria-label="Change mascot" onClick={() => setMenu((m) => !m)}>
        ✎
      </button>

      {menu && (
        <div className="mascot-menu" role="dialog" aria-label="Mascot settings">
          <fieldset>
            <legend>Character</legend>
            <label>
              <input type="radio" name="skin" checked={skin === "kit"} onChange={() => { setBroken(null); set({ skin: "kit" }); }} /> Puff
            </label>
            <label>
              <input type="radio" name="skin" checked={skin === "puff"} onChange={() => set({ skin: "puff" })} /> Simple Puff
            </label>
            {manifest.map((s) => (
              <label key={s.id}>
                <input
                  type="radio"
                  name="skin"
                  checked={skin === s.id}
                  onChange={() => {
                    setBroken(null);
                    setMsg("");
                    set({ skin: s.id });
                  }}
                />{" "}
                {s.name}
              </label>
            ))}
            {upload && (
              <label>
                <input type="radio" name="skin" checked={skin === "upload"} onChange={() => set({ skin: "upload" })} /> {upload.name}
              </label>
            )}
          </fieldset>

          <div className="mascot-row">
            <label className="btn">
              Upload .riv
              <input type="file" accept=".riv" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
            {upload && (
              <button type="button" className="btn" onClick={removeUpload}>
                Remove upload
              </button>
            )}
          </div>

          {skin === "kit" && (
            <label>
              <input type="checkbox" checked={prefs.headphones} onChange={(e) => set({ headphones: e.target.checked })} /> Headphones
            </label>
          )}

          {skin === "puff" && (
            <>
              <div className="mascot-row" role="group" aria-label="Color">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={prefs.color === c ? "swatch on" : "swatch"}
                    style={{ background: c }}
                    aria-label={`Color ${c}`}
                    aria-pressed={prefs.color === c}
                    onClick={() => set({ color: c })}
                  />
                ))}
                <input type="color" aria-label="Custom color" value={prefs.color} onChange={(e) => set({ color: e.target.value })} />
              </div>
              <div className="mascot-row" role="group" aria-label="Accessory">
                {ACCESSORIES.map((a) => (
                  <button key={a} type="button" className={prefs.accessory === a ? "btn solid" : "btn"} onClick={() => set({ accessory: a })}>
                    {a === "none" ? "None" : a[0].toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </>
          )}

          <label className="mascot-size">
            Size
            <input type="range" min={80} max={260} value={prefs.size} onChange={(e) => set({ size: Number(e.target.value) })} />
          </label>

          {msg && <p className="hint">{msg}</p>}

          <div className="mascot-row">
            <button type="button" className="btn" onClick={() => set({ visible: false })}>
              Hide
            </button>
            <button type="button" className="btn" onClick={() => setMenu(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
