"use client";

import { useRef, useState } from "react";
import type { Cfg } from "@/features/settings/cfg";
import { useCfg } from "@/features/settings/provider";
import { useArt } from "./art";
import { SPRITES, moveOf, type MascotState } from "./prefs";
import PuffSvg from "./puff";
import SpriteSkin from "./sprite";
import RiveSkin from "./rive";

const poses = { idle: "chill", listening: "sunshine", speaking: "sunshine", thinking: "pillow", resting: "sleep" };

type ArtProps = { state: MascotState; move?: string };

/** The chosen animation plays while the mascot is idle or music plays. Thinking, speaking and resting keep their own. */
const FREE: MascotState[] = ["idle", "listening"];

export function MascotArt({ state }: { state: MascotState }) {
  const { mas } = useCfg().cfg;
  const { skin } = mas;
  const move = FREE.includes(state) ? moveOf(skin, mas.move) : undefined;
  const { skins, upload } = useArt(skin);
  const file = skins.find((s) => s.id === skin)?.src;
  // The key gives a new character, or a new upload, a fresh start after one that failed to load.
  if (skin === "upload" && upload)
    return <Art key={"upload" + upload.at} state={state} mas={mas} buffer={upload.buf} />;
  return <Art key={skin} state={state} mas={mas} move={move} src={file} />;
}

type SkinProps = ArtProps & { mas: Cfg["mas"]; src?: string; buffer?: ArrayBuffer };

function Art({ state, move, mas, src, buffer }: SkinProps) {
  const [broken, setBroken] = useState(false);
  const fail = () => setBroken(true);
  const { skin, follow } = mas;
  if (!broken && SPRITES[skin])
    return (
      <SpriteSkin
        dir={SPRITES[skin]}
        state={state}
        headphones={mas.headphones}
        look={mas.look}
        follow={follow}
        move={move}
        onError={fail}
      />
    );
  if (!broken && skin === "pengu") return <Pengu state={state} move={move} />;
  if (!broken && (src || buffer)) return <RiveSkin state={state} src={src} buffer={buffer} follow={follow} onError={fail} />;
  return <PuffSvg state={state} color={mas.color} accessory={mas.accessory} />;
}

const PICTURES = [...new Set(Object.values(poses))];

/**
 * Pengu is four still pictures. Without a chosen move he shows one, as before. With one, the pictures stack and the
 * pose changes by opacity, and CSS moves the stack by transform only (see .pengu in app/globals.css).
 */
function Pengu({ state, move }: ArtProps) {
  const pose = poses[state];
  if (!move) return <img src={"/mascots/" + pose + ".webp"} alt="" draggable={false} />;
  return (
    <span className={"pengu " + move} aria-hidden="true">
      {PICTURES.map((name) => (
        <img key={name} src={"/mascots/" + name + ".webp"} alt="" draggable={false} data-on={name === pose || undefined} />
      ))}
    </span>
  );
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
