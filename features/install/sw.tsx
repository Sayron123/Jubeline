"use client";

import { useEffect } from "react";
import { startInstallCapture } from "./install";

export default function RegisterSW() {
  useEffect(() => {
    startInstallCapture();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
