import type { Metadata } from "next";
import TermsBody from "@/features/legal/terms";

export const metadata: Metadata = { title: "Terms · Jubeline" };

export default function Terms() {
  return (
    <article className="glass site-prose site-legal">
      <h1>Terms of use</h1>
      <TermsBody />
    </article>
  );
}
