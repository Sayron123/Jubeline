import Link from "next/link";
import { repo } from "@/shared/lib/dl";

const links = [
  ["Docs", "/docs"],
  ["Privacy", "/privacy"],
  ["Terms", "/terms"],
  ["License", "/license"],
  ["GitHub", repo],
];

export function SiteLinks({ contact = false }: { contact?: boolean }) {
  return (
    <div className="site-links">
      {links.map(([title, href]) => (
        <Link key={title} href={href}>
          {title}
        </Link>
      ))}
      {contact && <Link href="/privacy#contact">Contact</Link>}
    </div>
  );
}
