"use client";

import { createContext, useContext } from "react";

export type ThemeMode = "dark" | "light";

export interface AppShellContextValue {
  openMobileMenu: () => void;
  closeMobileMenu: () => void;
  openShutdown: () => void;
  toggleCollapsed: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const context = useContext(AppShellContext);
  if (!context) throw new Error("useAppShell must be used inside AppShell");
  return context;
}
