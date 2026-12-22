import { NextResponse, type NextRequest } from "next/server";
import { cors } from "@/shared/lib/cors";

/** Lets the bundled desktop and mobile apps call the API from their own origins. */
export function proxy(req: NextRequest) {
  const headers = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
  return res;
}

export const config = { matcher: "/api/:path*" };
