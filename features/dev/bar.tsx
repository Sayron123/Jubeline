"use client";

import { Link, usePath } from "@/shared/nav";
import { ArrowLeft, Copy, Minus, Square, X } from "lucide-react";
import { invoke, useDesktop } from "./bridge";
import { grab, toggleMaximize, useWindowState } from "./window";

export default function NativeBar() {
  const path = usePath();
  const native = useDesktop();
  if (!native || path === "/player") return null;
  return <Bar />;
}

/** Its own component, so the website never subscribes to the window state. */
function Bar() {
  const { maximized } = useWindowState();
  return (
    <div className="native-bar" onMouseDown={grab}>
      <Link href="/player">
        <ArrowLeft size={16} /> Back to player
      </Link>
      <button aria-label="Minimize" title="Minimize" onClick={() => void invoke("minimize")}>
        <Minus size={16} />
      </button>
      <button
        aria-label={maximized ? "Restore" : "Maximize"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={toggleMaximize}
      >
        {maximized ? <Copy size={14} /> : <Square size={14} />}
      </button>
      <button aria-label="Close" title="Close" onClick={() => void invoke("close")}>
        <X size={16} />
      </button>
    </div>
  );
}
