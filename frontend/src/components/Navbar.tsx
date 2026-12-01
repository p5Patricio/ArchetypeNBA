"use client";

import { usePathname } from "next/navigation";
import { MODE_ROUTES, isBettingRoute } from "@/lib/modes";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";
import { useAppShell } from "@/components/layout/AppShell";
import { ModeToggle } from "./ModeToggle";
import { Switch } from "@/components/ui/Switch";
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
  const isBetting = isBettingRoute(pathname);
  const selectedSeasonId = currentSeasonId !== undefined ? currentSeasonId : seasonId;
  const handleSeasonChange = (nextId: number, label?: string) => {
    setSeason(nextId, label);
    onSeasonChange?.(nextId, label);
  };
  const currentRoute = MODE_ROUTES.find((route) => route.href === pathname);
  const pageTitle = pathname === "/"
    ? t("nav_dashboard")
    : currentRoute?.label[language]
      ?? pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ?? "ArchetypeNBA";

  return (
    <header className="sticky top-0 z-30 flex h-[4.25rem] items-center justify-between gap-2 border-b border-border-subtle bg-background/85 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={openMobileMenu}
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-border-subtle bg-surface-1 text-text-secondary hover:text-text-primary md:hidden"
          aria-label={language === "es" ? "Abrir menú" : "Open menu"}
        >
          <Icon name="menu" size={18} />
        </button>
        <h1 className="truncate text-sm font-semibold tracking-tight text-text-primary sm:text-base">{pageTitle}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <ModeToggle />

        {!isBetting ? (
          <>
            {onOpenSearch ? (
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
            ) : null}

            {(onSeasonChange || selectedSeasonId !== null) ? (
              <SeasonSelect
                value={selectedSeasonId}
                onChange={handleSeasonChange}
                className="hidden border-border-subtle bg-surface-1 text-text-primary sm:block"
              />
            ) : null}

            <Switch
              checked={unitSystem === "imperial"}
              onCheckedChange={(checked) => setUnitSystem(checked ? "imperial" : "metric")}
              aria-label={`${t("unit_metric")} / ${t("unit_imperial")}`}
              labelLeft="cm/kg"
              labelRight="ft/lbs"
              size="sm"
              className="hidden lg:inline-flex"
            />
          </>
        ) : null}

        <Switch
          checked={language === "en"}
          onCheckedChange={(checked) => setLanguage(checked ? "en" : "es")}
          aria-label={`${t("lang_es")} / ${t("lang_en")}`}
          labelLeft={t("lang_es")}
          labelRight={t("lang_en")}
          size="sm"
        />

        <button
          type="button"
          onClick={openShutdown}
          className="hidden size-11 place-items-center rounded-xl border border-border-subtle text-text-muted hover:border-danger/40 hover:text-danger md:grid"
          aria-label={language === "es" ? "Detener servicios" : "Stop services"}
          title={language === "es" ? "Detener servicios" : "Stop services"}
        >
          <Icon name="power" size={17} />
        </button>
      </div>
    </header>
  );
}
