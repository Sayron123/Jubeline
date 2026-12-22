import { useSyncExternalStore } from "react";

type Bridge = { core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> } };

function bridge() {
  if (typeof window !== "undefined") return (window as Window & { __TAURI__?: Bridge }).__TAURI__;
}

export const desktop = () => !!bridge();

const still = () => () => {};
/** desktop() for rendering: false on the server and while the website hydrates, so the markup matches. */
export const useDesktop = () => useSyncExternalStore(still, desktop, () => false);

export async function invoke<T = void>(cmd: string, args?: Record<string, unknown>) {
  const app = bridge();
  if (!app) throw new Error("Desktop only");
  return app.core.invoke<T>(cmd, args);
}
