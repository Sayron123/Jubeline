"use client";

import { useEffect, useRef } from "react";
import { STATE_VALUE, type MascotState } from "@/lib/mascot";

type Props = {
  src?: string; // URL of a .riv
  buffer?: ArrayBuffer; // or the bytes of one
  state: MascotState;
  onError: () => void;
};

type RiveInstance = {
  cleanup: () => void;
  stateMachineInputs: (name: string) => { name: string; value: number | boolean }[] | undefined;
};

// Plays a Rive file. The file should have a state machine with a number input named "state"
// (0 idle, 1 listening, 2 speaking, 3 thinking, 4 resting). Without a state machine, the first animation loops.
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
          autoplay: true,
          autoBind: false,
          onLoad: () => {
            r.resizeDrawingSurfaceToCanvas();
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
