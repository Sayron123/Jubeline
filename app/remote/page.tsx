import type { Metadata } from "next";
import RemoteApp from "@/components/RemoteApp";

export const metadata: Metadata = { title: "Jubeline remote" };

export default function RemotePage() {
  return <RemoteApp />;
}
