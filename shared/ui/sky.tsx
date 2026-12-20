"use client";

import { useEffect, useRef } from "react";
import { useCfg } from "@/features/settings/provider";

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.0*p-1.0,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec3 tint;
uniform float t;
out vec4 pixel;
void main(){
  vec2 uv = gl_FragCoord.xy / size;
  vec2 p = uv + 0.09 * vec2(sin(5.*uv.y+t),cos(4.*uv.x-t));
  float a = length(p - vec2(.24+.13*cos(t),.68+.16*sin(t)));
  float b = length(p - vec2(.87+.14*sin(t),.46+.21*cos(t)));
  float c = length(p - vec2(.46+.16*sin(t*.8),.06));
  vec3 glow = tint * .62 * exp(-7.*a*a) + vec3(.67,.18,.44)*exp(-8.*b*b) + vec3(.10,.34,.77)*exp(-9.*c*c);
  float grain = fract(sin(dot(gl_FragCoord.xy,vec2(11.763,84.32)))*4532.);
  pixel=vec4(glow+grain*.016,1.);
}`;

function paint(gl: WebGL2RenderingContext, accent: string) {
  const program = gl.createProgram();
  if (!program) return;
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
  gl.uniform3fv(
    gl.getUniformLocation(program, "tint"),
    [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) / 255),
  );
  const size = gl.getUniformLocation(program, "size");
  const time = gl.getUniformLocation(program, "t");
  let frame = 0,
    last = 0,
    elapsed = 0,
    hidden = false;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / 30) return;
    elapsed += Math.min(100, now - last);
    last = now;
    gl.uniform1f(time, elapsed * 0.00012);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function resize() {
    gl.canvas.width = Math.ceil(innerWidth / 2);
    gl.canvas.height = Math.ceil(innerHeight / 2);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.uniform2f(size, gl.canvas.width, gl.canvas.height);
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

export default function Sky() {
  const {
    cfg: { accent, intensity, motion },
  } = useCfg();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (/Chrome\/|Chromium\//.test(navigator.userAgent)) document.documentElement.dataset.refraction = "";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    const start = () => {
      stop?.();
      const gl =
        motion && !reduced.matches && intensity ? el.getContext("webgl2", { antialias: false, alpha: false }) : null;
      stop = gl ? paint(gl, accent) : undefined;
      el.hidden = !stop;
    };
    start();
    reduced.addEventListener("change", start);
    el.addEventListener("webglcontextlost", start);
    return () => {
      stop?.();
      reduced.removeEventListener("change", start);
      el.removeEventListener("webglcontextlost", start);
    };
  }, [accent, motion, !!intensity]);
  return (
    <>
      <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
        <filter id="rim" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <canvas ref={ref} className="sky" aria-hidden style={{ opacity: intensity / 160 }} />
    </>
  );
}
