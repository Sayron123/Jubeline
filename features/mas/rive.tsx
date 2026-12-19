"use client";

import { useEffect, useRef } from "react";
import { STATE_VALUE, type MascotState } from "./prefs";

type Props = {
  src?: string;
  buffer?: ArrayBuffer;
  state: MascotState;
  onError: () => void;
};

type RiveInstance = {
  cleanup: () => void;
  stateMachineInputs: (name: string) => { name: string; value: number | boolean }[] | undefined;
};

export default function RiveSkin({ src, buffer, state, onError }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rive = useRef<RiveInstance | null>(null);
  const input = useRef<{ value: number | boolean } | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const fail = useRef(onError);
  fail.current = onError;

  useEffect(() => {
    let dead = false;
    input.current = null;

    import("@rive-app/canvas")
      .then(({ Rive, RuntimeLoader }) => {
        if (dead || !canvas.current) return;
        RuntimeLoader.setWasmUrl("/vendor/rive.wasm");
        const r = new Rive({
          ...(src ? { src } : { buffer }),
          canvas: canvas.current,
          autoplay: false,
          autoBind: false,
          onLoad: () => {
            r.resizeDrawingSurfaceToCanvas();
            if(matchMedia("(prefers-reduced-motion: reduce)").matches){r.drawFrame();return;}
            const names = r.stateMachineNames ?? [];
            if (names.length === 0) {
              const first = r.animationNames?.[0];
              if (first) r.play(first);
              return;
            }
            r.play(names[0]);
            const found = (r.stateMachineInputs(names[0]) ?? []).find((i) => i.name === "state");
            if (found) {
              input.current = found;
              found.value = STATE_VALUE[latest.current];
            }
          },
          onLoadError: () => !dead && fail.current(),
        });
        rive.current = r as unknown as RiveInstance;
      })
      .catch(() => !dead && fail.current());

    return () => {
      dead = true;
      rive.current?.cleanup();
      rive.current = null;
    };
  }, [src, buffer]);

  useEffect(() => {
    if (input.current) input.current.value = STATE_VALUE[state];
  }, [state]);

  return <canvas ref={canvas} width={512} height={512} className="rive-canvas" aria-label="Mascot" role="img" />;
}
