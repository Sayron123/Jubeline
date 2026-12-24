"use client";

import { useCallback } from "react";
import { useCfg } from "@/features/settings/provider";
import { useReducedMotion } from "@/shared/hooks/motion";
import { useLite } from "@/shared/hooks/phone";
import { rgb } from "@/shared/lib/sky";

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.0*p-1.0,0.,1.);
}`;

// One soft wave between the two colors. Every pixel is a blend of them and nothing else.
const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec3 high;
uniform vec3 low;
uniform float t;
out vec4 pixel;
void main(){
  vec2 uv = gl_FragCoord.xy / size;
  vec2 p = uv + .1 * vec2(sin(4.*uv.y+t),cos(3.5*uv.x-t));
  float wave = .2*sin(3.4*p.x+t) + .13*sin(5.2*p.x-1.7*p.y-t*.8);
  float mixed = smoothstep(.12,.88,p.y+wave);
  float grain = fract(sin(dot(gl_FragCoord.xy,vec2(11.763,84.32)))*4532.)-.5;
  pixel=vec4(mix(low,high,mixed)+grain*.012,1.);
}`;

/**
 * Animates the background on a canvas at up to 30 frames a second, pausing while the page or
 * the desktop window is hidden.
 *
 * @param el - its `data-top` and `data-bottom` hold the colors. They are read on every frame,
 *   so a new color shows at once without rebuilding the program or restarting the wave.
 * @returns stops the loop, or undefined when WebGL2 is unavailable
 */
function paint(el: HTMLCanvasElement) {
  const gl = el.getContext("webgl2", { antialias: false, alpha: false });
  const program = gl?.createProgram();
  if (!gl || !program) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const [size, time, high, low] = ["size", "t", "high", "low"].map((name) => gl.getUniformLocation(program, name));
  let frame = 0,
    last = 0,
    elapsed = 0,
    hidden = false;
  function draw() {
    gl!.uniform1f(time, elapsed * 0.00012);
    gl!.uniform3fv(high, rgb(el.dataset.top!).map((v) => v / 255));
    gl!.uniform3fv(low, rgb(el.dataset.bottom!).map((v) => v / 255));
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / 30) return;
    elapsed += Math.min(100, now - last);
    last = now;
    draw();
  }
  function resize() {
    el.width = Math.ceil(innerWidth / 2);
    el.height = Math.ceil(innerHeight / 2);
    gl!.viewport(0, 0, el.width, el.height);
    gl!.uniform2f(size, el.width, el.height);
    draw(); // resizing cleared the canvas
  }
  function sync(ev?: Event) {
    if (ev?.type === "jubeline-hidden") hidden = (ev as CustomEvent<boolean>).detail;
    cancelAnimationFrame(frame);
    if (!document.hidden && !hidden) frame = requestAnimationFrame(tick);
  }
  resize();
  sync();
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("jubeline-hidden", sync);
  window.addEventListener("resize", resize);
  return () => {
    document.removeEventListener("visibilitychange", sync);
    window.removeEventListener("jubeline-hidden", sync);
    window.removeEventListener("resize", resize);
    cancelAnimationFrame(frame);
    gl.deleteProgram(program);
  };
}

/** Switches on the bent light at the edges of the glass, in browsers that can draw it. */
function refract() {
  if (/Chrome\/|Chromium\//.test(navigator.userAgent)) document.documentElement.dataset.refraction = "";
  return () => void delete document.documentElement.dataset.refraction;
}

/** Switches off what phones and tablets draw too slowly. styles/glass.css reads it. */
function calm() {
  document.documentElement.dataset.lite = "";
  return () => void delete document.documentElement.dataset.lite;
}

/**
 * The moving background. The canvas covers the still one that glass.css draws on <body> from
 * the same two colors, which is all that shows on phones and tablets, with animation off, reduced motion on, or no WebGL2.
 */
export default function Sky() {
  const { cfg, sky } = useCfg();
  const lite = useLite();
  const still = useReducedMotion() || !cfg.motion || lite;
  const run = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (!el) return;
      let stop = still ? undefined : paint(el);
      el.hidden = !stop;
      function halt() {
        stop?.();
        stop = undefined;
        el!.hidden = true;
      }
      el.addEventListener("webglcontextlost", halt);
      return () => {
        halt();
        el.removeEventListener("webglcontextlost", halt);
      };
    },
    [still],
  );
  return (
    <>
      <svg ref={lite ? calm : refract} aria-hidden width="0" height="0" style={{ position: "absolute" }}>
        <filter id="rim" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <canvas ref={run} className="sky" aria-hidden data-top={sky.top} data-bottom={sky.bottom} />
    </>
  );
}
