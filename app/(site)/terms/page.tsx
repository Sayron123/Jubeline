import type { Metadata } from "next";
import Link from "next/link";
import { legal } from "../legal";

export const metadata: Metadata = { title: "Terms · Jubeline" };

export default function Terms() {
  return (
    <article className="glass site-prose site-legal">
      <h1>Terms of use</h1>
      <p>
        Last updated {legal.date}. These terms cover personal use of Jubeline, operated by {legal.name}. Read our{" "}
        <Link href="/privacy">privacy notice</Link> before using the service.
      </p>

      <h2>YouTube playback</h2>
      <p>
        Jubeline uses YouTube API Services. By using Jubeline, you agree to be bound by the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>. The{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a> describes how Google handles your
        information.
      </p>
      <p>
        Do not scrape the service, download YouTube videos, extract audio, hide or cover video, block player controls or
        ads, or circumvent playback restrictions. Respect the rights of creators and use only files and artwork you have
        permission to use.
      </p>

      <h2>Accounts, AI and limits</h2>
      <p>
        Keep passwords, pairing codes and API keys private. Do not access other people's accounts or evade usage limits.
        Search and AI allowances may change. When you supply your own keys, the provider's terms, quotas and charges
        apply.
      </p>
      <p>
        AI replies can be inaccurate and can start or queue unexpected tracks. Review the{" "}
        <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a> before using Gemini. Use it only where
        eligible. Avoid sending sensitive information.
      </p>

      <h2>Availability</h2>
      <p>
        Jubeline is provided as is, without guarantees of availability, accuracy or uninterrupted access, subject to
        rights that apply under local law. Features depend on external services and may change or stop working.
      </p>

      <h2>Source and contact</h2>
      <p>
        See the <Link href="/license">open source license status</Link> for the project. For questions, contact{" "}
        {legal.email}.
      </p>
    </article>
  );
}
