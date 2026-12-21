import { Smartphone } from "lucide-react";
import type { System } from "@/shared/lib/dl";

export function Os({ os }: { os: System }) {
  if (os === "ios") return <Smartphone size={20} aria-hidden="true" />;
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {os === "windows" && <path d="M2 3h9v8H2zm11 0h9v8h-9zM2 13h9v8H2zm11 0h9v8h-9z" />}
      {os === "macos" && (
        <path d="M12 6c0-2.6 1.8-4.4 4.8-5 0 2.7-1.8 4.8-4.8 5Zm7.8 2.8c-3.3 1.8-3.5 6.1.7 8a14 14 0 0 1-3.5 5.1c-1.4 1.4-3.1-.1-5.1-.1-2.2 0-3.2 1.7-5.2-.2C3 18 .9 10.1 5.2 7.3c2.7-1.8 4.8 0 6.5 0 1.5 0 4.9-2.6 8.1 1.5Z" />
      )}
      {os === "android" && (
        <path
          fillRule="evenodd"
          d="M1 18a11 11 0 0 1 5.6-9.2L4.2 4.6l1.2-.7 2.5 4.3a11.4 11.4 0 0 1 8.2 0l2.5-4.3 1.2.7-2.4 4.2A11 11 0 0 1 23 18Zm6-5a1.2 1.2 0 1 0 .01 0Zm10 0a1.2 1.2 0 1 0 .01 0Z"
        />
      )}
      {os === "docker" && (
        <path d="M1.5 12.6C1.5 9.2 4.4 7 8.4 7h6.5c2.5 0 4.4 1.1 5.5 2.8.5-.9.9-2 1-3.3 1 .9 1.6 2.4 1.2 4.1-.3 1.3-1 2.4-2.1 3.3C18.8 17.9 15.4 19 11 19c-5.2 0-9.5-2.5-9.5-6.4Zm14.2-2.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z" fillRule="evenodd" />
      )}
    </svg>
  );
}
