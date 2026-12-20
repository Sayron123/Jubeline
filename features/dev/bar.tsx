"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Minus, X } from "lucide-react";
import { desktop, invoke } from "./bridge";

export default function NativeBar() {
  const path = usePathname();
  const [native, setNative] = useState(false);
  useEffect(() => setNative(desktop()), []);
  if (!native || path === "/player") return null;
  return (
    <div
      className="native-bar"
      onPointerDown={(ev) => {
        if (ev.button === 0 && ev.target === ev.currentTarget) void invoke("drag");
      }}
    >
      <Link href="/player">
        <ArrowLeft size={16} /> Back to player
      </Link>
      <button aria-label="Minimize" onClick={() => void invoke("minimize")}>
        <Minus size={16} />
      </button>
      <button aria-label="Close" onClick={() => void invoke("close")}>
        <X size={16} />
      </button>
    </div>
  );
}
