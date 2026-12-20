import type { Metadata } from "next";
import Link from "next/link";
import { Download, Share, SquarePlus, Check } from "lucide-react";
import { compose, dl, latest, run, systems, type System } from "@/shared/lib/dl";
import { Os } from "../os";
import { Code, Pwa } from "./tools";

export const metadata: Metadata = { title: "Download · Jubeline" };

function Platform({ os, children }: { os: System; children: React.ReactNode }) {
  return (
    <section className="glass site-platform" id={os}>
      <h2>
        <Os os={os} />
        {systems[os]}
      </h2>
      {children}
      <Link href={"/docs/install/" + os}>{systems[os]} install guide →</Link>
    </section>
  );
}

function FileLink({ file, label }: { file: keyof typeof dl; label: string }) {
  return (
    <a className="site-btn" href={dl[file]}>
      <Download size={16} />
      {label}
    </a>
  );
}

export default function DownloadPage() {
  return (
    <>
      <section className="site-intro">
        <h1>Get Jubeline</h1>
        <p>
          Installers require access to the <a href={latest}>latest GitHub release</a>. You can always{" "}
          <Link href="/player">play in your browser</Link>.
        </p>
      </section>
      <div className="site-dl">
        <Platform os="windows">
          <p>
            Choose an unsigned Windows installer. If SmartScreen warns you, check the release source first. Only if you
            trust the file, choose <b>More info → Run anyway</b> when available.
          </p>
          <div className="site-actions">
            <FileLink file="exe" label="Windows .exe" />
            <FileLink file="msi" label="Windows .msi" />
          </div>
        </Platform>
        <Platform os="macos">
          <p>
            Open the unsigned disk image and drag Jubeline into Applications. If you trust the source, right-click
            Jubeline and choose <b>Open</b>. Newer macOS versions may require{" "}
            <b>Privacy &amp; Security → Open Anyway</b>.
          </p>
          <div className="site-actions">
            <FileLink file="arm" label="Apple silicon .dmg" />
            <FileLink file="intel" label="Intel .dmg" />
          </div>
        </Platform>
        <Platform os="ios">
          <p>
            For the free web app, open this page in Safari. Tap Share, then Add to Home Screen. Enable Open as Web App
            if offered and tap Add.
          </p>
          <details className="site-watch">
            <summary>Show Safari steps</summary>
            <ol className="site-ios" aria-label="Safari installation">
              <li>
                <Share />
                Share
              </li>
              <li>
                <SquarePlus />
                Add to Home Screen
              </li>
              <li>
                <Check />
                Add
              </li>
            </ol>
          </details>
        </Platform>
        <Platform os="android">
          <p>
            Use the browser install prompt for the web app, or get the signed Android package from GitHub once a release
            is available.
          </p>
          <div className="site-actions">
            <Pwa />
            <FileLink file="apk" label="Android .apk" />
          </div>
        </Platform>
        <Platform os="docker">
          <p>
            Prepare your <Link href="/docs/env">.env file</Link> first. Once you have registry access to the published
            image, run this command or use the Compose file below.
          </p>
          <Code text={run} />
          <h3>compose.yml</h3>
          <Code text={compose} />
        </Platform>
      </div>
    </>
  );
}
