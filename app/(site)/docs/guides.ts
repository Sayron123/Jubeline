import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { platforms } from "@/shared/lib/dl";

/** The guides, in reading order. Each is a Markdown file in content/docs. */
export const pages = [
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

/** Every guide with its title, address on the site and Markdown body. Read from disk once per build. */
export const guides = cache(async () =>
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
