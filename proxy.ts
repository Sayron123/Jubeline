import { NextResponse, type NextRequest } from "next/server";
import { cors, fromUs } from "@/shared/lib/cors";

/** Lets the bundled desktop and mobile apps call the API from their own origins, and keeps other websites out. */
export function proxy(req: NextRequest) {
  const headers = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
  if (!fromUs(req.headers))
    return NextResponse.json({ error: "origin", message: "Open Jubeline to use this." }, { status: 403, headers: { ...headers, "Cache-Control": "no-store" } });
  const res = NextResponse.next();
  for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
  return res;
}

export const config = { matcher: "/api/:path*" };
