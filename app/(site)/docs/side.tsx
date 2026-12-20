"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

type Guide = { title: string; href: string; body: string };

export default function Side({ docs, cur }: { docs: Guide[]; cur: string }) {
  const [query, setQuery] = useState("");
  const find = query.trim().toLowerCase();
  const hits = docs.filter(({ title, body }) => (title + " " + body).toLowerCase().includes(find));

  return (
    <aside className="glass site-side">
      <h2>Docs</h2>
      <label>
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search docs"
          placeholder="Search docs"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
      </label>
      {hits.length ? (
        <nav aria-label="Documentation">
          {hits.map(({ title, href }) => (
            <Link key={href} href={href} aria-current={href === cur ? "page" : undefined}>
              {title}
            </Link>
          ))}
        </nav>
      ) : (
        <p role="status">No matching guides.</p>
      )}
    </aside>
  );
}
