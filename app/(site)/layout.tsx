import type { ReactNode } from "react";
import Link from "next/link";
import Brand from "@/shared/ui/brand";
import { SiteLinks } from "./links";
import Nav from "./nav";
import "@/styles/site.css";

export default function Site({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a href="#main" className="site-skip">
        Skip to content
      </a>
      <Nav />
      <main id="main">{children}</main>
      <footer className="site-foot">
        <Link className="wordmark" aria-label="Jubeline home" href="/">
          <Brand />
        </Link>
        <SiteLinks />
      </footer>
    </div>
  );
}
