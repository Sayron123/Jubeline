type Bridge = { core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> } };

function bridge() {
  if (typeof window !== "undefined") return (window as Window & { __TAURI__?: Bridge }).__TAURI__;
}

export const desktop = () => !!bridge();

export async function invoke<T = void>(cmd: string, args?: Record<string, unknown>) {
  const app = bridge();
  if (!app) throw new Error("Desktop only");
  return app.core.invoke<T>(cmd, args);
}
