"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { BettingShell } from "@/components/betting/BettingShell";
import { Sidebar } from "@/components/Sidebar";
import { ShutdownModal } from "@/components/ShutdownModal";
import { usePreferences } from "@/context/PreferencesContext";
import { isBettingRoute } from "@/lib/modes";
import { AppShellContext, type AppShellContextValue, type ThemeMode } from "./shellContext";

export { useAppShell } from "./shellContext";

const THEME_STORAGE_KEY = "archetype_nba_theme";
const themeListeners = new Set<() => void>();

function readClientTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerTheme(): ThemeMode {
  return "dark";
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      document.documentElement.dataset.theme = readClientTheme();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function applyAndPersistTheme(next: ThemeMode) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  themeListeners.forEach((listener) => listener());
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = usePreferences();
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isShutdownOpen, setIsShutdownOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, readClientTheme, getServerTheme);

  useEffect(() => {
    if (!isMobileOpen) return;
    const dialog = document.querySelector<HTMLElement>('aside[role="dialog"]');
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableItems = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [],
    ).filter((element) => element.offsetParent !== null);
    focusableItems()[0]?.focus();

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableItems();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeydown);
    return () => {
      window.removeEventListener("keydown", handleKeydown);
      previousFocus?.focus();
    };
  }, [isMobileOpen]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const handleToggleTheme = () => {
    applyAndPersistTheme(theme === "dark" ? "light" : "dark");
  };

  const contextValue = useMemo<AppShellContextValue>(
    () => ({
      openMobileMenu: () => setIsMobileOpen(true),
      closeMobileMenu: () => setIsMobileOpen(false),
      openShutdown: () => setIsShutdownOpen(true),
      toggleCollapsed: () => {
        setCollapsed((previous) => !previous);
      },
      theme,
      setTheme: applyAndPersistTheme,
    }),
    [theme],
  );

  // Two products, two shells: bet tracking never shows the laboratory's sidebar or background.
  if (isBettingRoute(pathname)) {
    return (
      <AppShellContext.Provider value={contextValue}>
        <BettingShell>
          {children}
          <ShutdownModal isOpen={isShutdownOpen} onClose={() => setIsShutdownOpen(false)} />
        </BettingShell>
      </AppShellContext.Provider>
    );
  }

  return (
    <AppShellContext.Provider value={contextValue}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[var(--radius-md)] focus:bg-surface-1 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-text-primary focus:shadow-raised"
      >
        {t("skip_to_content")}
      </a>
      <Sidebar
        isOpen={isMobileOpen}
        onClose={() => setIsMobileOpen(false)}
        onOpenShutdown={() => setIsShutdownOpen(true)}
        collapsed={collapsed}
        onToggleCollapsed={contextValue.toggleCollapsed}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
      <div
        id="main-content"
        tabIndex={-1}
        className={`min-h-screen transition-[padding] duration-300 ease-premium motion-reduce:transition-none ${collapsed ? "md:pl-[5.25rem]" : "md:pl-72"}`}
      >
        {children}
      </div>
      <ShutdownModal isOpen={isShutdownOpen} onClose={() => setIsShutdownOpen(false)} />
    </AppShellContext.Provider>
  );
}
