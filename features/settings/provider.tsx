"use client";

import { createContext, useContext, useState } from "react";
import { defaults, type Cfg } from "./cfg";

const Context = createContext<{ cfg: Cfg; setCfg: (patch: Partial<Cfg>) => void }>({ cfg: defaults, setCfg: () => {} });
export const useCfg = () => useContext(Context);

export function Prefs({ children }: { children: React.ReactNode }) {
  const [cfg, set] = useState(defaults);
  return (
    <Context.Provider value={{ cfg, setCfg: (patch) => set((prev) => ({ ...prev, ...patch })) }}>
      {children}
    </Context.Provider>
  );
}
