"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, Globe } from "lucide-react";
import { detect, systems, platforms, type System } from "@/shared/lib/dl";
import { Os } from "./os";

export default function Choices() {
  const [os, setOs] = useState<System | null>(null);
  useEffect(() => setOs(detect(navigator.userAgent, navigator.maxTouchPoints)), []);
  return (
    <section className="glass site-choices" aria-labelledby="choices">
      <h2 id="choices">Install choices</h2>
      <Link className="site-btn hot" href={os ? "/download#" + os : "/download"}>
        {os ? <Os os={os} /> : <Download size={18} />}
        {os === "ios" ? "Install on iOS" : os ? "Download for " + systems[os] : "Choose a platform"}
      </Link>
      <div className="os-links">
        {platforms
          .filter((item) => item !== os)
          .map((item) => (
            <Link key={item} href={"/download#" + item}>
              <Os os={item} />
              {systems[item]}
              <ChevronRight size={17} aria-hidden="true" />
            </Link>
          ))}
      </div>
      <Link className="site-open" href="/player">
        <Globe size={18} aria-hidden="true" /> Open in browser
      </Link>
    </section>
  );
}
