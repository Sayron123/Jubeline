"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useInstall } from "@/features/install/install";

export function Code({ text }: { text: string }) {
  const [status, setStatus] = useState("Copy");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
      window.setTimeout(() => setStatus("Copy"), 2500);
    } catch {
      setStatus("Select and copy manually");
    }
  }

  return (
    <div className="site-code">
      <pre tabIndex={0}>
        <code>{text}</code>
      </pre>
      <button onClick={copy} aria-live="polite">
        {status === "Copied" ? <Check size={15} /> : <Copy size={15} />}
        {status}
      </button>
    </div>
  );
}

export function Pwa() {
  const { install, installed } = useInstall();
  const [hint, setHint] = useState(false);

  async function ask() {
    try {
      if (!(await install())) setHint(true);
    } catch {
      setHint(true);
    }
  }

  if (installed) return <span>Installed on this device</span>;
  return (
    <>
      <button className="site-btn" onClick={ask}>
        Install as app
      </button>
      {hint && <p role="status">In your browser menu, choose Install app or Add to Home screen.</p>}
    </>
  );
}
