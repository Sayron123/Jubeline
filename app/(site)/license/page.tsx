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
      <p>Puff’s on-device voices use these, each under its own license:</p>
      <ul>
        <li>
          <a href="https://huggingface.co/hexgrad/Kokoro-82M">Kokoro-82M</a> voice model, Apache License 2.0, downloaded
          from Hugging Face only when you ask.
        </li>
        <li>
          <a href="https://github.com/CrealikaCom/misaki-js">misaki-js</a> and its data, Apache License 2.0 (
          <a href="/vendor/kokoro/misaki-js/LICENSE">license</a>, <a href="/vendor/kokoro/misaki-js/NOTICE">notice</a>,{" "}
          <a href="/vendor/kokoro/misaki-js/THIRD_PARTY_NOTICES.md">data sources</a>,{" "}
          <a href="/vendor/kokoro/misaki-js/licenses/spacy.txt">spaCy MIT license</a>).
        </li>
        <li>
          <a href="https://github.com/microsoft/onnxruntime">ONNX Runtime Web</a>, MIT License, Copyright (c) Microsoft
          Corporation.
        </li>
      </ul>
      <Link href="/privacy#contact">Contact the project owner →</Link>
    </article>
  );
}
