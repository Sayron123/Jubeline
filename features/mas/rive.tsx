"use client";

import { useReducedMotion } from "@/shared/hooks/motion";
import { useLite } from "@/shared/hooks/phone";
import { useCallback, useRef } from "react";
import { watchSeen } from "./pace";
import { STATE_VALUE, type MascotState } from "./prefs";

type Props = {
  src?: string;
  buffer?: ArrayBuffer;
  state: MascotState;
  /** Let the file react to the pointer. */
  follow: boolean;
  onError: () => void;
};

export default function RiveSkin({ src, buffer, state, follow, onError }: Props) {
  const reduce = useReducedMotion();
  const lite = useLite();
  const input = useRef<{ value: number | boolean } | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const fail = useRef(onError);
  fail.current = onError;

  /** Loads the file and plays it until the canvas goes away. */
  const play = useCallback((canvas: HTMLCanvasElement) => {
    let dead = false;
    let rive: { cleanup: () => void; startRendering: () => void; stopRendering: () => void } | null = null;
    // Rive sets its own pace. On phones it rests while it is scrolled away.
    const stop = lite && !reduce ? watchSeen(canvas, (seen) => (seen ? rive?.startRendering() : rive?.stopRendering())) : undefined;

    import("@rive-app/canvas")
      .then(({ Rive, RuntimeLoader }) => {
        if (dead) return;
        RuntimeLoader.setWasmUrl("/vendor/rive.wasm");
        const r = new Rive({
          ...(src ? { src } : { buffer }),
          canvas,
          autoplay: false,
          autoBind: false,
          onLoad: () => {
            r.resizeDrawingSurfaceToCanvas();
            if (reduce) {
              r.drawFrame();
              return;
            }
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
        rive = r;
      })
      .catch(() => !dead && fail.current());

    return () => {
      dead = true;
      stop?.();
      rive?.cleanup();
      input.current = null;
    };
  }, [src, buffer, reduce, lite]);

  /** Tells the file which state to play. Runs again when `state` changes. */
  const tell = useCallback(() => {
    if (input.current) input.current.value = STATE_VALUE[state];
    return () => {};
  }, [state]);

  // Rive listens for the pointer on the canvas itself, so this stops it at once and the file plays on.
  const style = follow ? undefined : ({ pointerEvents: "none" } as const);
  return (
    <canvas ref={play} width={512} height={512} className="rive-canvas" style={style} aria-label="Mascot" role="img">
      <i ref={tell} />
    </canvas>
  );
}
