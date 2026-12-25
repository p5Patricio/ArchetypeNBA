"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CommandPalette } from "@/components/CommandPalette";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";
import { dashboardSummary } from "@/lib/betting/data";
import { systemIssues } from "@/lib/betting/status";
import { useNow, useResource } from "@/lib/betting/useResource";
import { homeForMode, navRoutesForMode, routeForPathname, type ModeRoute } from "@/lib/modes";
import { useAppShell } from "@/components/layout/shellContext";
import { useCopy } from "./useCopy";

const ROUTES = navRoutesForMode("betting");
/** The four a phone shows; the rest is behind "More". */
const PRIMARY = ROUTES.slice(0, 4);
const SECONDARY = ROUTES.slice(4);

/** Shell of the bet tracking product: a top bar on wide screens, a bottom bar on phones. */
export function BettingShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { c, lang } = useCopy();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const active = routeForPathname(pathname)?.href;
  const name = (route: ModeRoute) => (route.navLabel ?? route.label)[lang];

  const title = `${name(ROUTES.find((route) => route.href === active) ?? ROUTES[0])}, ${c.shell.nav}`;

  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <div data-surface="betting" className="flex flex-col pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-0">
      <a href="#main-content" className="bt-button sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60]" data-strong>
        {lang === "es" ? "Ir al contenido" : "Skip to content"}
      </a>
      <header className="sticky top-0 z-30 bg-ground">
        <div className="mx-auto flex h-14 w-full max-w-[1600px] items-stretch px-5 lg:h-15 lg:px-0">
          <Link href="/" className="flex items-center text-xl font-bold lg:px-8">
            {c.shell.brand}
          </Link>
          <nav aria-label={c.shell.nav} className="hidden items-stretch lg:flex">
            {ROUTES.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                aria-current={active === route.href ? "page" : undefined}
                className="flex items-center px-3 text-lg font-semibold text-mut hover:text-ink aria-[current=page]:bg-plane aria-[current=page]:text-ink xl:px-4"
              >
                {name(route)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-stretch lg:pr-5">
            <SystemStatus />
            <Link href={homeForMode("analysis")} className="hidden items-center px-3 font-medium text-mut hover:text-ink lg:flex">
              {c.shell.lab}
            </Link>
            <div className="hidden xl:flex">
              <LanguageButton />
              <ThemeButton />
            </div>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1600px] flex-1 outline-none">
        {children}
      </main>
      <footer className="bt-small mx-auto w-full max-w-[1600px] px-5 py-5 text-mut lg:px-8">{c.common.simulated}</footer>

      <PhoneBar active={active} name={name} />
      <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen((open) => !open)} />
    </div>
  );
}

/** One line that says whether the numbers can be trusted right now, and leads to the details. */
function SystemStatus() {
  const { c } = useCopy();
  const { data, error } = useResource(dashboardSummary);
  const now = useNow();
  const issues = data ? systemIssues(data, now) : [];
  const state = error ? "offline" : !data ? "checking" : issues.length ? "warnings" : "fine";
  const text = { offline: c.shell.offline, checking: c.shell.checking, warnings: c.shell.warnings(issues.length), fine: c.shell.upToDate }[state];
  const icon = { offline: "statusError", checking: "clock", warnings: "statusWarn", fine: "statusOk" } as const;
  return (
    <Link href="/system" className="flex min-w-11 items-center justify-end gap-1.5 px-2 font-medium text-mut hover:text-ink lg:px-3">
      <Icon name={icon[state]} size={18} className={state === "offline" || state === "warnings" ? "text-ink" : undefined} />
      <span className={state === "offline" || state === "warnings" ? "font-semibold text-ink" : undefined}>{text}</span>
    </Link>
  );
}

function LanguageButton({ className = "" }: { className?: string }) {
  const { language, setLanguage } = usePreferences();
  const { c } = useCopy();
  return (
    <button
      type="button"
      onClick={() => setLanguage(language === "es" ? "en" : "es")}
      aria-label={c.shell.toOtherLanguage}
      title={c.shell.toOtherLanguage}
      className={`grid min-w-11 cursor-pointer place-items-center font-semibold text-mut hover:text-ink ${className}`}
    >
      {c.shell.otherLanguage}
    </button>
  );
}

function ThemeButton() {
  const { theme, setTheme } = useAppShell();
  const { c } = useCopy();
  const label = theme === "dark" ? c.shell.toLight : c.shell.toDark;
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={label}
      title={label}
      className="grid min-w-11 cursor-pointer place-items-center text-mut hover:text-ink"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={20} />
    </button>
  );
}

function PhoneBar({ active, name }: { active: string | undefined; name: (route: ModeRoute) => string }) {
  const { c } = useCopy();
  const { theme, setTheme } = useAppShell();
  const { language, setLanguage } = usePreferences();
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  const inMore = SECONDARY.some((route) => route.href === active);
  const item = "flex min-w-0 flex-col items-center justify-center gap-0.5 text-[0.8125rem] font-semibold text-mut aria-[current=page]:bg-plane aria-[current=page]:text-ink";
  const row = "flex min-h-13 w-full cursor-pointer items-center gap-3 px-5 text-left text-lg font-semibold aria-[current=page]:bg-plane-2";

  return (
    <>
      <nav aria-label={c.shell.nav} className="fixed inset-x-0 bottom-0 z-30 bg-ground pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="grid h-15 grid-cols-5">
          {PRIMARY.map((route) => (
            <Link key={route.href} href={route.href} aria-current={active === route.href ? "page" : undefined} className={item}>
              <Icon name={route.icon} size={22} />
              {name(route)}
            </Link>
          ))}
          <button type="button" aria-haspopup="dialog" aria-current={inMore ? "page" : undefined} onClick={() => sheet.current?.showModal()} className={`${item} cursor-pointer`}>
            <Icon name="menu" size={22} />
            {c.shell.more}
          </button>
        </div>
      </nav>
      <dialog ref={sheet} className="bt-sheet" aria-label={c.shell.more} onClick={(event) => event.target === event.currentTarget && close()}>
        <div className="py-2">
          {SECONDARY.map((route) => (
            <Link key={route.href} href={route.href} onClick={close} aria-current={active === route.href ? "page" : undefined} className={row}>
              <Icon name={route.icon} size={22} />
              {name(route)}
            </Link>
          ))}
          <Link href={homeForMode("analysis")} onClick={close} className={row}>
            <Icon name="analytics" size={22} />
            {c.shell.lab}
          </Link>
          <button type="button" className={row} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={22} />
            {theme === "dark" ? c.shell.toLight : c.shell.toDark}
          </button>
          <button type="button" className={row} onClick={() => setLanguage(language === "es" ? "en" : "es")}>
            <Icon name="international" size={22} />
            {c.shell.toOtherLanguage}
          </button>
          <button type="button" className={`${row} text-mut`} onClick={close}>
            <Icon name="close" size={22} />
            {c.common.close}
          </button>
        </div>
      </dialog>
    </>
  );
}
