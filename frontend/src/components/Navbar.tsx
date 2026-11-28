"use client";

import { usePathname } from "next/navigation";
import { MODE_ROUTES } from "@/lib/modes";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";
import { useAppShell } from "@/components/layout/AppShell";
import { SeasonSelect } from "./SeasonSelect";

interface NavbarProps {
  currentSeasonId?: number | null;
  onSeasonChange?: (seasonId: number, seasonLabel?: string) => void;
  onOpenSearch?: () => void;
}

export function Navbar({ currentSeasonId, onSeasonChange, onOpenSearch }: NavbarProps) {
  const pathname = usePathname();
  const { language, setLanguage, unitSystem, setUnitSystem, t, seasonId, setSeason } = usePreferences();
  const { openMobileMenu, openShutdown } = useAppShell();
  const selectedSeasonId = currentSeasonId !== undefined ? currentSeasonId : seasonId;
  const handleSeasonChange = (nextId: number, label?: string) => {
    setSeason(nextId, label);
    onSeasonChange?.(nextId, label);
  };
  const currentRoute = MODE_ROUTES.find((route) => route.href === pathname);
  const pageTitle = pathname === "/"
    ? t("nav_dashboard")
    : currentRoute?.label[language]
      ?? (pathname === "/analytics"
        ? MODE_ROUTES.find((route) => route.href === "/")?.label[language] ?? "NBA analytics"
        : pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ?? "ArchetypeNBA");

  return (
    <header className="sticky top-0 z-30 flex h-[4.25rem] items-center justify-between gap-3 border-b border-border-subtle bg-background/85 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={openMobileMenu}
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-border-subtle bg-surface-1 text-text-secondary hover:text-text-primary md:hidden"
          aria-label={language === "es" ? "Abrir menú" : "Open menu"}
        >
          <Icon name="menu" size={18} />
        </button>
        <h1 className="truncate text-sm font-semibold tracking-tight text-text-primary sm:text-base">{pageTitle}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-1 px-3 py-2 text-xs text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          aria-label={t("nav_search_placeholder")}
        >
          <Icon name="search" size={15} />
          <span className="hidden sm:inline">{t("nav_search_placeholder")}</span>
          <kbd className="hidden rounded border border-border-subtle bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-text-muted lg:inline">⌘K</kbd>
        </button>

        {(onSeasonChange || selectedSeasonId !== null) && (
          <SeasonSelect
            value={selectedSeasonId}
            onChange={handleSeasonChange}
            className="hidden border-border-subtle bg-surface-1 text-text-primary sm:block"
          />
        )}

        <div className="flex items-center rounded-xl border border-border-subtle bg-surface-1 p-0.5" role="group" aria-label={language === "es" ? "Idioma" : "Language"}>
          <button
            type="button"
            onClick={() => setLanguage("es")}
            aria-pressed={language === "es"}
            className={`rounded-lg px-2 py-1 text-[10px] font-bold ${language === "es" ? "bg-surface-3 text-text-primary" : "text-text-muted"}`}
            title="Español"
          >ES</button>
          <button
            type="button"
            onClick={() => setLanguage("en")}
            aria-pressed={language === "en"}
            className={`rounded-lg px-2 py-1 text-[10px] font-bold ${language === "en" ? "bg-surface-3 text-text-primary" : "text-text-muted"}`}
            title="English"
          >EN</button>
        </div>

        <div className="hidden items-center rounded-xl border border-border-subtle bg-surface-1 p-0.5 lg:flex" role="group" aria-label={language === "es" ? "Sistema de unidades" : "Unit system"}>
          <button type="button" onClick={() => setUnitSystem("metric")} aria-pressed={unitSystem === "metric"} className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${unitSystem === "metric" ? "bg-surface-3 text-text-primary" : "text-text-muted"}`}>cm/kg</button>
          <button type="button" onClick={() => setUnitSystem("imperial")} aria-pressed={unitSystem === "imperial"} className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${unitSystem === "imperial" ? "bg-surface-3 text-text-primary" : "text-text-muted"}`}>ft/lbs</button>
        </div>

        <button
          type="button"
          onClick={openShutdown}
          className="hidden size-9 place-items-center rounded-xl border border-border-subtle text-text-muted hover:border-danger/40 hover:text-danger md:grid"
          aria-label={language === "es" ? "Detener servicios" : "Stop services"}
          title={language === "es" ? "Detener servicios" : "Stop services"}
        >
          <Icon name="power" size={17} />
        </button>
      </div>
    </header>
  );
}
