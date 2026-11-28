"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { ShutdownModal } from "@/components/ShutdownModal";

type ThemeMode = "dark" | "light";

interface AppShellContextValue {
  openMobileMenu: () => void;
  closeMobileMenu: () => void;
  openShutdown: () => void;
  toggleCollapsed: () => void;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const context = useContext(AppShellContext);
  if (!context) throw new Error("useAppShell must be used inside AppShell");
  return context;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isShutdownOpen, setIsShutdownOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    if (!isMobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isMobileOpen]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const contextValue = useMemo<AppShellContextValue>(
    () => ({
      openMobileMenu: () => setIsMobileOpen(true),
      closeMobileMenu: () => setIsMobileOpen(false),
      openShutdown: () => setIsShutdownOpen(true),
      toggleCollapsed: () => {
        setCollapsed((previous) => !previous);
      },
    }),
    [],
  );

  return (
    <AppShellContext.Provider value={contextValue}>
      <Sidebar
        isOpen={isMobileOpen}
        onClose={() => setIsMobileOpen(false)}
        onOpenShutdown={() => setIsShutdownOpen(true)}
        collapsed={collapsed}
        onToggleCollapsed={contextValue.toggleCollapsed}
        theme={theme}
        onToggleTheme={() => setTheme((current) => current === "dark" ? "light" : "dark")}
      />
      <div className={`min-h-screen transition-[padding] duration-300 ease-premium motion-reduce:transition-none ${collapsed ? "md:pl-[5.25rem]" : "md:pl-72"}`}>
        {children}
      </div>
      <ShutdownModal isOpen={isShutdownOpen} onClose={() => setIsShutdownOpen(false)} />
    </AppShellContext.Provider>
  );
}
