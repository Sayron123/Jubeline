import type { Metadata } from "next";
import RemoteApp from "@/features/remote/remote";

export const metadata: Metadata = { title: "Jubeline remote" };

export default function RemotePage() {
  return <RemoteApp />;
}
