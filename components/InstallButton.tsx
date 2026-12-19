"use client";

import { useState } from "react";
import { useInstall } from "@/lib/install";

/** "Install app" button. Uses the browser's install dialog, or shows how to install by hand. */
export default function InstallButton({ solid = false }: { solid?: boolean }) {
  const { canPrompt, installed, ios, install } = useInstall();
  const [help, setHelp] = useState(false);

  if (installed) return null;

  const click = async () => {
    if (canPrompt) {
      await install();
      return;
    }
    setHelp((h) => !h);
  };

  return (
    <span className="install">
      <button type="button" className={solid ? "btn solid" : "btn"} onClick={click} aria-expanded={canPrompt ? undefined : help}>
        Install app
      </button>
      {help && (
        <span className="notice install-help" role="status">
          {ios
            ? "Tap the Share button, then Add to Home Screen."
            : "Open your browser menu and choose Install app or Add to Home Screen. Chrome, Edge and Brave support this."}
        </span>
      )}
    </span>
  );
}
