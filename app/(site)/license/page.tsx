import type { Metadata } from "next";
import Link from "next/link";
import { repo } from "@/shared/lib/dl";

export const metadata: Metadata = { title: "License · Jubeline" };

export default function License() {
  return (
    <article className="glass site-prose site-legal">
      <h1>License</h1>
      <p>
        The <a href={repo}>Jubeline repository</a> has no published open source license for this version. Contact the
        project owner before reusing or distributing the code or artwork.
      </p>
      <p>
        Third-party packages retain their own licenses. The <Link href="/terms">terms of use</Link> cover the Jubeline
        service.
      </p>
      <Link href="/privacy#contact">Contact the project owner →</Link>
    </article>
  );
}
