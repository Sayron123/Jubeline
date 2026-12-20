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
        <path d="M8 3h3v3H8zM4 7h3v3H4zm4 0h3v3H8zm4 0h3v3h-3zM0 11h3v3H0zm4 0h3v3H4zm4 0h3v3H8zm4 0h3v3h-3zm4 0h2v3h-2zM1 15h14q3 0 4-1.6c-.9-1.8-.7-3.4.1-4.9 1 .6 2 1.8 2.1 3.1q1.3-.5 2.8.3c-.6 1.8-2 2.4-3.6 2.6Q17 22 9 21.5 2 21 1 15Z" />
      )}
    </svg>
  );
}
