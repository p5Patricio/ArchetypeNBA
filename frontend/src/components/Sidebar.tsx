"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { usePreferences } from "@/context/PreferencesContext";
import { MODE_ROUTES } from "@/lib/modes";
import BranchedMenu, { type BranchedMenuItem } from "@/components/reactbits/BranchedMenu";
import { Icon, type IconName } from "@/components/icons/registry";
import { ModeToggle } from "./ModeToggle";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenShutdown: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

interface NavLink {
  href: string;
  label: string;
  icon: IconName;
}

export function Sidebar({
  isOpen,
  onClose,
  onOpenShutdown,
  collapsed,
  onToggleCollapsed,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, language } = usePreferences();
  const renderCollapsed = collapsed && !isOpen;
  const primaryLinks: NavLink[] = [
    { href: "/", label: "Dashboard", icon: "dashboard" },
    {
      href: "/paper",
      label: MODE_ROUTES.find((route) => route.href === "/paper")?.label[language] ?? "Paper trading",
      icon: "paper",
    },
    {
      href: "/league",
      label: MODE_ROUTES.find((route) => route.href === "/league")?.label[language] ?? "Model league",
      icon: "league",
    },
    {
      href: "/props",
      label: MODE_ROUTES.find((route) => route.href === "/props")?.label[language] ?? "Props",
      icon: "props",
    },
    {
      href: "/betting",
      label: MODE_ROUTES.find((route) => route.href === "/betting")?.label[language] ?? "Betting",
      icon: "betting",
    },
  ];
  const labelFor = (href: string, fallback: string) => {
    const route = MODE_ROUTES.find((item) => item.href === href);
    return route?.label[language] ?? fallback;
  };
  const analyticsItems: BranchedMenuItem[] = [
    {
      label: language === "es" ? "Franquicias y jugadores" : "Teams and players",
      children: [
        { value: "/analytics", label: labelFor("/", "Scouting Hub"), icon: <Icon name="analytics" size={16} /> },
        { value: "/teams", label: labelFor("/teams", "Teams"), icon: <Icon name="teams" size={16} /> },
        { value: "/player", label: labelFor("/player", "Player scouting"), icon: <Icon name="player" size={16} /> },
        { value: "/contracts", label: labelFor("/contracts", "Contracts"), icon: <Icon name="contracts" size={16} /> },
      ],
    },
    {
      label: language === "es" ? "Análisis de cancha" : "On-court analysis",
      children: [
        { value: "/matchups", label: labelFor("/matchups", "Matchups"), icon: <Icon name="matchups" size={16} /> },
        { value: "/versus", label: labelFor("/versus", "Versus"), icon: <Icon name="versus" size={16} /> },
        { value: "/lineup", label: labelFor("/lineup", "Lineup"), icon: <Icon name="lineup" size={16} /> },
        { value: "/shot-zones", label: labelFor("/shot-zones", "Shot zones"), icon: <Icon name="shotZones" size={16} /> },
        { value: "/training", label: labelFor("/training", "Training"), icon: <Icon name="training" size={16} /> },
      ],
    },
    {
      label: language === "es" ? "Historia y descubrimiento" : "History and discovery",
      children: [
        { value: "/galaxy", label: labelFor("/galaxy", "Galaxy"), icon: <Icon name="galaxy" size={16} /> },
        { value: "/doppelgangers", label: labelFor("/doppelgangers", "Doppelgängers"), icon: <Icon name="doppelgangers" size={16} /> },
        { value: "/timeline", label: labelFor("/timeline", "Timeline"), icon: <Icon name="timeline" size={16} /> },
        { value: "/hall-of-fame", label: labelFor("/hall-of-fame", "Hall of Fame"), icon: <Icon name="hallOfFame" size={16} /> },
      ],
    },
    {
      label: language === "es" ? "Agenda" : "Schedule",
      children: [
        { value: "/week", label: language === "es" ? "Semana" : "Week", icon: <Icon name="schedule" size={16} /> },
      ],
    },
  ];
  const activeAnalyticsPath = analyticsItems
    .flatMap((item) => item.children ?? [])
    .find((item) => pathname === item.value || pathname.startsWith(`${item.value}/`))?.value;

  return (
    <>
      {isOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm md:hidden"
          aria-label={language === "es" ? "Cerrar menú" : "Close menu"}
          onClick={onClose}
        />
      ) : null}
      <aside
        role={isOpen ? "dialog" : "complementary"}
        aria-modal={isOpen || undefined}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border-subtle bg-surface-1/95 shadow-raised backdrop-blur-xl transition-[width,transform] duration-300 ease-premium motion-reduce:transition-none ${
          renderCollapsed ? "w-72 md:w-[5.25rem]" : "w-72"
        } ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
        aria-label={language === "es" ? "Navegación principal" : "Primary navigation"}
      >
        <div className="flex h-[4.5rem] items-center justify-between border-b border-border-subtle px-4">
          <Link href="/" onClick={onClose} className="flex min-w-0 items-center gap-3 rounded-lg">
            <span className="relative size-9 shrink-0 overflow-hidden rounded-xl border border-border-strong bg-surface-2">
              <Image src="/archetypenba-logo.jpg" alt="" fill priority sizes="36px" className="object-cover" />
            </span>
            {!renderCollapsed ? (
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-text-primary">
                  Archetype<span className="text-accent">NBA</span>
                </span>
                <span className="block truncate text-[10px] text-text-muted">{t("brand_tagline")}</span>
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="hidden size-8 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-surface-3 hover:text-text-primary md:grid"
            aria-label={t(collapsed ? "sidebar_expand" : "sidebar_collapse")}
            title={t(collapsed ? "sidebar_expand" : "sidebar_collapse")}
          >
            <Icon name="chevronDown" size={16} className={collapsed ? "-rotate-90" : "rotate-90"} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-3 md:hidden"
            aria-label={language === "es" ? "Cerrar menú" : "Close menu"}
          >
            <Icon name="close" size={17} />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <nav className="space-y-1" aria-label={language === "es" ? "Apuestas" : "Betting navigation"}>
            {!collapsed ? (
              <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-text-muted">
                {language === "es" ? "Apuestas · paper trading" : "Betting · paper trading"}
              </p>
            ) : null}
            {primaryLinks.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                   title={renderCollapsed ? item.label : undefined}
                  className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors duration-150 motion-reduce:transition-none ${
                    active
                      ? "border-accent/30 bg-accent/10 font-semibold text-text-primary"
                      : "border-transparent text-text-secondary hover:border-border-subtle hover:bg-surface-2 hover:text-text-primary"
                  } ${renderCollapsed ? "justify-center" : ""}`}
                >
                  <Icon name={item.icon} size={18} className={active ? "text-accent" : "text-text-muted group-hover:text-text-primary"} />
                  {!renderCollapsed ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </nav>

          <div className="my-5 border-t border-border-subtle" />
          {!renderCollapsed ? (
            <>
              <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-text-muted">
                {language === "es" ? "NBA analytics" : "NBA analytics"}
              </p>
              <BranchedMenu
                items={analyticsItems}
                defaultOpen={[0, 1, 2, 3]}
                activeValue={pathname === "/" ? "/analytics" : activeAnalyticsPath ?? pathname}
                color="var(--text-secondary)"
                accentColor="var(--accent)"
                lineColor="var(--border-strong)"
                width={255}
                rowHeight={34}
                indent={28}
                fontSize={12}
                className="w-full pl-3 text-xs"
                onSelect={(value) => {
                  router.push(value);
                  onClose();
                }}
              />
            </>
          ) : null}
        </div>

        <div className={`border-t border-border-subtle p-3 ${renderCollapsed ? "flex flex-col items-center" : "space-y-3"}`}>
          <ModeToggle fullWidth />
          <div className={`flex items-center ${renderCollapsed ? "flex-col gap-2 pt-2" : "justify-between"}`}>
            {!renderCollapsed ? <span className="text-xs text-text-muted">{theme === "dark" ? "Dark theme" : "Light theme"}</span> : null}
            <button
              type="button"
              onClick={onToggleTheme}
              className="grid size-9 place-items-center rounded-xl border border-border-subtle bg-surface-2 text-text-secondary hover:border-border-strong hover:text-accent"
              aria-label={language === "es" ? "Cambiar tema" : "Toggle theme"}
              title={language === "es" ? "Cambiar tema" : "Toggle theme"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>
            {onOpenShutdown ? (
              <button
                type="button"
                onClick={onOpenShutdown}
                className="grid size-9 place-items-center rounded-xl border border-border-subtle text-text-muted hover:border-danger/40 hover:text-danger"
                aria-label={language === "es" ? "Detener servicios" : "Stop services"}
                title={language === "es" ? "Detener servicios" : "Stop services"}
              >
                <Icon name="power" size={17} />
              </button>
            ) : null}
          </div>
        </div>
      </aside>
    </>
  );
}
