import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { compiler } from "markdown-to-jsx/react";
import { platforms } from "@/shared/lib/dl";
import Side from "../side";

type Props = { params: Promise<{ slug?: string[] }> };

export const dynamicParams = false;

const pages = [
  "start",
  ...platforms.map((os) => "install/" + os),
  "player",
  "puff",
  "settings",
  "keys",
  "remote",
  "shortcuts",
  "docker",
  "env",
  "faq",
];

const guides = cache(async () =>
  Promise.all(
    pages.map(async (id) => {
      const text = await readFile(join(process.cwd(), "content/docs", id + ".md"), "utf8");
      const end = text.indexOf("\n");
      const title = text.slice(2, end).trim();
      const href = id === "start" ? "/docs" : "/docs/" + id;
      return { title, href, body: text.slice(end).trim() };
    }),
  ),
);

async function index(params: Props["params"]) {
  const { slug } = await params;
  const i = slug?.length ? pages.indexOf(slug.join("/")) : 0;
  if (i < 0 || (i === 0 && slug?.length)) notFound();
  return i;
}

export function generateStaticParams() {
  return pages.map((id) => ({ slug: id === "start" ? [] : id.split("/") }));
}

export async function generateMetadata({ params }: Props) {
  return { title: (await guides())[await index(params)].title + " · Jubeline Docs" };
}

export default async function Docs({ params }: Props) {
  const i = await index(params);
  const docs = await guides();
  const cur = docs[i];
  const prev = docs[i - 1];
  const next = docs[i + 1];

  return (
    <div className="site-docs">
      <Side docs={docs} cur={cur.href} />
      <article className="glass site-prose">
        <h1>{cur.title}</h1>
        {compiler(cur.body, { disableParsingRawHTML: true })}
        <nav aria-label="More guides">
          {prev && <Link href={prev.href}>← {prev.title}</Link>}
          {next && <Link href={next.href}>{next.title} →</Link>}
        </nav>
      </article>
    </div>
  );
}
