"use client";

import { useEffect, useRef, useState } from "react";
import { useCfg } from "@/features/settings/provider";
import { loadManifest, loadUpload, type MascotState } from "./prefs";
import PuffSvg from "./puff";
import SpriteSkin from "./sprite";
import RiveSkin from "./rive";

const poses = { idle: "chill", listening: "sunshine", speaking: "sunshine", thinking: "pillow", resting: "sleep" };

type ArtProps = { state: MascotState; move?: string };

export function MascotArt({ state, move }: ArtProps) {
  const {
    cfg: { mas },
  } = useCfg();
  const [skins, setSkins] = useState<Awaited<ReturnType<typeof loadManifest>>>([]);
  const [upload, setUpload] = useState<Awaited<ReturnType<typeof loadUpload>>>(null);
  const [broken, setBroken] = useState("");
  const { skin } = mas;
  useEffect(() => {
    function update() {
      void loadUpload().then(setUpload);
      setBroken("");
    }
    void loadManifest().then(setSkins);
    update();
    window.addEventListener("jubeline:mas", update);
    return () => window.removeEventListener("jubeline:mas", update);
  }, [skin]);
  const chosen = skins.find((s) => s.id === skin);
  const fail = () => setBroken(skin);
  const simple = <PuffSvg state={state} color={mas.color} accessory={mas.accessory} />;
  if (broken === skin) return simple;
  if (skin === "pengu") return <img src={"/mascots/" + poses[state] + ".webp"} alt="" draggable={false} />;
  if (["kit", "moon", "sun"].includes(skin))
    return (
      <SpriteSkin
        key={skin}
        skin={skin}
        state={state}
        headphones={mas.headphones}
        look={mas.look}
        move={move}
        onError={fail}
      />
    );
  if (skin === "upload" && upload) return <RiveSkin state={state} buffer={upload.buf} onError={fail} />;
  if (chosen) return <RiveSkin state={state} src={chosen.src} onError={fail} />;
  return simple;
}

export default function Mascot({ state, open, hidden = false }: { state: MascotState; open: () => void; hidden?: boolean }) {
  const {
    cfg: { mas, puff },
    setCfg,
  } = useCfg();
  const drag = useRef<number | null>(null);
  const moved = useRef(false);
  if (!mas.visible || !puff || hidden) return null;
  const width = Math.round(56 + (mas.size - 80) * 0.21);
  return (
    <button
      type="button"
      className="buddy drop"
      aria-label="Chat with Puff"
      title="Chat with Puff · Drag along the top edge"
      style={{ width, left: (mas.y === 0 ? Math.max(38, Math.min(62, mas.x ?? 50)) : 50) + "%" }}
      onClick={(ev) => {
        if (!moved.current || ev.detail === 0) open();
      }}
      onPointerDown={(ev) => {
        drag.current = ev.clientX;
        moved.current = false;
        ev.currentTarget.setPointerCapture(ev.pointerId);
      }}
      onPointerMove={(ev) => {
        if (drag.current === null || Math.abs(ev.clientX - drag.current) < 5) return;
        moved.current = true;
        const box = ev.currentTarget.parentElement!.getBoundingClientRect();
        setCfg({ mas: { ...mas, x: Math.max(38, Math.min(62, (100 * (ev.clientX - box.left)) / box.width)), y: 0 } });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => setCfg({ mas: { ...mas, x: null, y: null } })}
    >
      <MascotArt state={state} />
    </button>
  );
}
