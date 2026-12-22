import type { Metadata } from "next";
import PrivacyBody from "@/features/legal/privacy";

export const metadata: Metadata = { title: "Privacy · Jubeline" };

export default function Privacy() {
  return (
    <article className="glass site-prose site-legal">
      <h1>Privacy</h1>
      <PrivacyBody />
    </article>
  );
}
