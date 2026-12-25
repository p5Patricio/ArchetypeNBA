"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icons/registry";
import { getPlayers, type PlayerListItem } from "@/lib/api";
import { PlayerAvatar } from "./PlayerAvatar";
import { usePreferences } from "@/context/PreferencesContext";
import { MODE_HOME, MODE_ROUTES, MODE_THEME, type AppMode, type ModeRoute } from "@/lib/modes";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  seasonId?: number | null;
}

export function CommandPalette({ isOpen, onClose, seasonId }: CommandPaletteProps) {
  const router = useRouter();
  const { t, language, mode } = usePreferences();
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<PlayerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Dialog behaviour: remember the trigger, trap Tab inside the panel and restore
  // focus to the trigger when the palette closes.
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const getFocusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.offsetParent !== null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || !panelRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      // Keep the existing loading feedback while the request settles; this state
      // update is the fetch trigger, matching the project's hooks-lint convention.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(true);
      getPlayers(undefined, seasonId || undefined)
        .then((data) => {
          setPlayers(data);
        })
        .catch(console.error)
        .finally(() => setLoading(false));

      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setQuery("");
    }
  }, [isOpen, seasonId]);

  // Results are derived from the query and the loaded players, never stored twice.
  const filtered = useMemo(() => {
    if (!query.trim()) return players.slice(0, 10);
    const q = query.toLowerCase();
    return players
      .filter(
        (p) =>
          p.player_name.toLowerCase().includes(q) ||
          (p.team_name && p.team_name.toLowerCase().includes(q)) ||
          (p.team_abbreviation && p.team_abbreviation.toLowerCase().includes(q)) ||
          (p.role_name && p.role_name.toLowerCase().includes(q))
      )
      .slice(0, 15);
  }, [query, players]);

  // Page entries: the two mode homes when idle, every navigable page when searching.
  // The current mode's pages are listed first; each row carries its mode badge.
  const pageGroups: { mode: AppMode; routes: ModeRoute[] }[] = (["analysis", "betting"] as AppMode[])
    .sort((a, b) => (a === mode ? -1 : b === mode ? 1 : 0))
    .map((m) => {
      const q = query.trim().toLowerCase();
      const routes = MODE_ROUTES.filter((r) => {
        if (r.mode !== m || !r.nav) return false;
        if (!q) return r.href === MODE_HOME[m];
        return (
          r.label.es.toLowerCase().includes(q) ||
          r.label.en.toLowerCase().includes(q) ||
          r.navLabel?.es.toLowerCase().includes(q) ||
          r.navLabel?.en.toLowerCase().includes(q) ||
          MODE_THEME[m].label.es.toLowerCase().includes(q) ||
          MODE_THEME[m].label.en.toLowerCase().includes(q)
        );
      });
      return { mode: m, routes };
    })
    .filter((g) => g.routes.length > 0);

  const hasResults = pageGroups.length > 0 || filtered.length > 0;

  if (!isOpen) return null;

  const handleSelectPage = (href: string) => {
    onClose();
    router.push(href);
  };

  const handleSelect = (playerName: string) => {
    onClose();
    router.push(`/player/${encodeURIComponent(playerName)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-surface-3 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-palette-title"
        className="w-full max-w-2xl overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 shadow-raised"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="command-palette-title" className="sr-only">
          {t("cmd_title")}
        </h2>
        {/* Search Bar */}
        <div className="relative flex items-center border-b border-border-subtle px-4 py-3.5 bg-surface-2 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[color:var(--focus-ring)]">
          <Icon name="search" className="h-5 w-5 text-accent mr-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("cmd_placeholder")}
            aria-label={t("cmd_search_label")}
            autoComplete="off"
            className="w-full bg-transparent text-base font-medium text-text-primary placeholder:text-text-muted outline-none sm:text-body"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("cmd_clear_search")}
              className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-md)] text-text-muted hover:text-text-secondary focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-2)]"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {/* Pages, grouped by mode */}
          {pageGroups.map((group) => {
            const theme = MODE_THEME[group.mode];
            return (
              <div key={group.mode} role="group" aria-label={theme.label[language]}>
                <div className="flex items-center gap-2 px-3 pb-1 pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    {t("cmd_group_pages")}
                  </span>
                  <span className={`rounded-[var(--radius-sm)] border px-1.5 py-0.5 text-[11px] font-black ${theme.badgeClass}`}>
                    {theme.badge[language]}
                  </span>
                </div>
                {group.routes.map((route) => {
                                    return (
                    <button
                      key={route.href}
                      onClick={() => handleSelectPage(route.href)}
                      className={`group flex w-full items-center justify-between rounded-[var(--radius-lg)] px-3 py-2 text-left transition ${theme.hoverRow}`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon name={route.icon} className={`h-4 w-4 ${theme.accentText}`} />
                        <span className="text-body font-bold text-text-primary">{((mode === "betting" && route.navLabel) || route.label)[language]}</span>
                      </span>
                      <Icon name="arrowRight" className="h-4 w-4 text-text-muted transition group-hover:text-text-secondary" />
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Players (NBA Analytics) */}
          {loading ? (
            <div className="py-8 text-center text-caption text-text-secondary">
              {t("cmd_loading")}
            </div>
          ) : !hasResults ? (
            <div className="py-8 text-center text-caption text-text-secondary">
              {t("cmd_no_results", { query })}
            </div>
          ) : (
            filtered.length > 0 && (
              <div role="group" aria-label={t("cmd_group_players")}>
                <div className="flex items-center gap-2 px-3 pb-1 pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    {t("cmd_group_players")}
                  </span>
                  <span className={`rounded-[var(--radius-sm)] border px-1.5 py-0.5 text-[11px] font-black ${MODE_THEME.analysis.badgeClass}`}>
                    {MODE_THEME.analysis.badge[language]}
                  </span>
                </div>
                {filtered.map((player) => (
                <button
                  key={player.player_id}
                  onClick={() => handleSelect(player.player_name)}
                  className="group flex w-full items-center justify-between rounded-[var(--radius-lg)] px-3 py-2 text-left transition hover:bg-accent/10"
                >
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      playerId={player.player_id}
                      playerName={player.player_name}
                      headshotUrl={player.headshot_url}
                      size={36}
                    />
                    <div>
                      <div className="text-body font-bold text-text-primary group-hover:text-accent transition">
                        {player.player_name}
                      </div>
                      <div className="flex items-center gap-2 text-caption text-text-secondary">
                        <span>{player.team_name || player.team_abbreviation || "NBA"}</span>
                        {player.role_name && (
                          <>
                            <span>•</span>
                            <span className="text-info font-semibold">{player.role_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-caption">
                      <span className="text-text-primary font-bold">{player.pts ? player.pts.toFixed(1) : 0}</span>{" "}
                      <span className="text-text-muted font-semibold">PPG</span>
                    </div>
                    <Icon name="arrowRight" className="h-4 w-4 text-text-muted group-hover:text-accent transition" />
                  </div>
                </button>
                ))}
              </div>
            )
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-2 px-4 py-2 text-[11px] text-text-secondary">
          <span>{t("cmd_hint")}</span>
          <kbd className="rounded-[var(--radius-xs)] border border-border-subtle bg-surface-1 px-1.5 py-0.5 font-mono text-[11px] shadow-soft">
            {t("cmd_close")}
          </kbd>
        </div>
      </div>
    </div>
  );
}
