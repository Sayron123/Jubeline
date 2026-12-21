import { Smartphone } from "lucide-react";
import type { System } from "@/shared/lib/dl";

export function Os({ os }: { os: System }) {
  if (os === "ios") return <Smartphone size={20} aria-hidden="true" />;
  if (os === "docker")
    return (
      <svg width="20" height="20" viewBox="0 0 1251.74 754.67" fill="currentColor" aria-hidden="true">
        {/* Official Docker mark from docker.com/company/newsroom/media-resources, drawn in the current text color. */}
        <path d="m1077.76 0c-75.81 0-137.27 61.46-137.27 137.27-.01-75.81-61.47-137.27-137.28-137.27h-173.98v110.51c0 84.77 68.72 153.49 153.49 153.49h86.97v82.26h-84.37c-131.59 0-238.28-106.66-238.28-238.25v-108.01h-323.58c-123.42 0-223.46 100.03-223.46 223.43v307.8c0 123.4 100.04 223.43 223.46 223.43h561.87c123.42 0 223.46-100.03 223.46-223.43v-267.23h89.46c84.77 0 153.49-68.72 153.49-153.49v-110.51z" />
      </svg>
    );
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
    </svg>
  );
}
