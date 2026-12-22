"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { TeamLogo } from "@/components/TeamLogo";
import { usePreferences } from "@/context/PreferencesContext";
import {
  getWeek,
  type WeekGameItem,
  type SideMarketView,
  type TeamInjuryEntry,
} from "@/lib/api";
import { Icon } from "@/components/icons/registry";
import { Switch } from "@/components/ui/Switch";

import { PageHeader } from "@/components/PageHeader";
export default function WeekViewPage() {
  const { language, t } = usePreferences();
  const isEs = language === "es";

  // Data states
  const [games, setGames] = useState<WeekGameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Filters
  const [days, setDays] = useState<number>(7);
  const [selectedDay, setSelectedDay] = useState<string>("all");
  const [teamSearch, setTeamSearch] = useState<string>("");
  const [onlyCandidates, setOnlyCandidates] = useState<boolean>(false);

  // Command palette state
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  // Expanded drawers per game (gameId -> { home: boolean, away: boolean, challengers: boolean })
  const [expandedState, setExpandedState] = useState<
    Record<number, { home?: boolean; away?: boolean; challengers?: boolean }>
  >({});

  const formatUpdateTime = useCallback(
    (date: Date) => {
      return date.toLocaleTimeString(isEs ? "es-MX" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    },
    [isEs]
  );

  const fetchWeekData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const data = await getWeek(days);
        setGames(data);
        setLastUpdated(formatUpdateTime(new Date()));
      } catch (err: unknown) {
        console.error("Error fetching week data:", err);
        setError(
          err instanceof Error
            ? err.message
            : isEs
            ? "No se pudo cargar la vista semanal."
            : "Failed to load week view."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [days, isEs, formatUpdateTime]
  );

  useEffect(() => {
    fetchWeekData();
  }, [fetchWeekData]);

  // Toggle drawer helpers
  const toggleDrawer = (gameId: number, type: "home" | "away" | "challengers") => {
    setExpandedState((prev) => {
      const current = prev[gameId] || {};
      return {
        ...prev,
        [gameId]: {
          ...current,
          [type]: !current[type],
        },
      };
    });
  };

  // Extract injury metadata from the first game that has it
  const injuryMeta = useMemo(() => {
    if (games.length === 0) return null;
    const firstWithMeta = games.find((g) => g.injury_snapshot_timestamp != null);
    if (!firstWithMeta) {
      return {
        timestamp: games[0].home_team.injuries.snapshot_timestamp,
        isStale: games[0].home_team.injuries.stale,
      };
    }
    return {
      timestamp: firstWithMeta.injury_snapshot_timestamp,
      isStale: firstWithMeta.injury_snapshot_stale,
    };
  }, [games]);

  // Unique days list
  const availableDays = useMemo(() => {
    const map = new Map<string, { en: string; es: string; date: string }>();
    for (const g of games) {
      if (!map.has(g.local_date)) {
        map.set(g.local_date, {
          date: g.local_date,
          en: g.day_name,
          es: g.day_name_es,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [games]);

  // Filtered games
  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      // Day filter
      if (selectedDay !== "all" && g.local_date !== selectedDay) {
        return false;
      }

      // Team filter
      if (teamSearch.trim()) {
        const query = teamSearch.toLowerCase().trim();
        const homeMatch =
          g.home_team.name.toLowerCase().includes(query) ||
          g.home_team.abbreviation.toLowerCase().includes(query);
        const awayMatch =
          g.away_team.name.toLowerCase().includes(query) ||
          g.away_team.abbreviation.toLowerCase().includes(query);
        if (!homeMatch && !awayMatch) {
          return false;
        }
      }

      // Candidate-only filter
      if (onlyCandidates) {
        const hasCandidate =
          g.home_market.would_qualify || g.away_market.would_qualify;
        if (!hasCandidate) {
          return false;
        }
      }

      return true;
    });
  }, [games, selectedDay, teamSearch, onlyCandidates]);

  // Group filtered games by day
  const groupedByDay = useMemo(() => {
    const groups: Record<string, WeekGameItem[]> = {};
    for (const g of filteredGames) {
      if (!groups[g.local_date]) {
        groups[g.local_date] = [];
      }
      groups[g.local_date].push(g);
    }
    return groups;
  }, [filteredGames]);

  // Format plain language reasons
  const formatReason = (reason: string): string => {
    switch (reason) {
      case "ok":
        return isEs ? "Candidato elegible (+EV)" : "Candidate eligible (+EV)";
      case "edge_below_min":
        return isEs ? "Ventaja del modelo < 2 pp" : "Model edge < 2 pp";
      case "ev_below_min":
        return isEs ? "Valor esperado < 2%" : "Expected value < 2%";
      case "no_sharp_reference":
        return isEs ? "Sin línea Pinnacle de referencia" : "No Pinnacle sharp line";
      case "no_quotes":
        return isEs ? "Sin cuotas disponibles" : "No quotes available";
      case "game_started":
        return isEs ? "Partido ya iniciado" : "Game already tipped off";
      case "missing_ratings":
        return isEs ? "Faltan ratings de equipo" : "Missing team ratings";
      case "invalid_input":
        return isEs ? "Parámetros inválidos" : "Invalid parameters";
      default:
        return reason;
    }
  };

  // Format quote age
  const formatQuoteAge = (minutes: number | null | undefined): string => {
    if (minutes == null) return "";
    if (minutes < 60) return `${Math.round(minutes)}m`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.round(hours / 24);
    return `${days}d`;
  };

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      {/* Main Container offset for desktop sidebar */}
      <main className="">
        {/* ========================================================================= */}
        {/* HERO SECTION */}
        {/* ========================================================================= */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-info/10 via-surface-2 to-surface-1 py-8 lg:py-12 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-3">
                {/* Pill Badge */}
                <div className="inline-flex items-center gap-2 rounded-full border border-info/30 bg-info/10 px-3.5 py-1 text-caption font-black text-info shadow-soft">
                  <Icon name="date" className="h-3.5 w-3.5 text-info" />
                  <span>
                    {isEs
                      ? "VISTA SEMANAL • PREDICCIONES & PAPER TRADING"
                      : "WEEKLY VIEW • PREDICTIONS & PAPER TRADING"}
                  </span>
                </div>

                {/* Headline */}
                <PageHeader icon="schedule" title={t("page_week_title")} description={t("page_week_subtitle")} />
</div>

              {/* Actions & Refresh */}
              <div className="flex flex-wrap items-center gap-3">
                {lastUpdated && (
                  <div className="flex items-center gap-1.5 text-caption font-semibold text-text-secondary">
                    <Icon name="clock" className="h-3.5 w-3.5" />
                    <span>{lastUpdated}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fetchWeekData(true)}
                  disabled={refreshing || loading}
                  aria-label={isEs ? "Actualizar datos semanales" : "Refresh week data"}
                  className="inline-flex items-center gap-2 min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-4 py-2 text-caption font-bold text-text-primary shadow-soft transition hover:bg-surface-2 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-info/50 disabled:opacity-50"
                >
                  <Icon name="refresh"
                    className={`h-3.5 w-3.5 text-text-secondary ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span>{refreshing ? (isEs ? "Cargando..." : "Refreshing...") : isEs ? "Actualizar" : "Refresh"}</span>
                </button>
              </div>
            </div>

            {/* Injury Report Status & Age Warning Banner */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {injuryMeta?.timestamp ? (
                <div
                  className={`inline-flex items-center gap-2 rounded-[var(--radius-md)] border px-3 py-1.5 text-caption font-semibold shadow-soft ${
                    injuryMeta.isStale
                      ? "border-warning/30 bg-warning/10 text-warning"
                      : "border-success/30 bg-success/10 text-success"
                  }`}
                >
                  {injuryMeta.isStale ? (
                    <Icon name="statusWarn" className="h-4 w-4 text-warning" />
                  ) : (
                    <Icon name="metric" className="h-4 w-4 text-success" />
                  )}
                  <span>
                    {isEs ? "Reporte de Lesiones: " : "Injury Report: "}
                    {new Date(injuryMeta.timestamp).toLocaleString(isEs ? "es-MX" : "en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {injuryMeta.isStale && (
                      <span className="ml-1 font-bold text-warning">
                        {isEs ? "(Desactualizado > 36h)" : "(Stale > 36h)"}
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-[var(--radius-md)] border border-border-subtle bg-surface-2 px-3 py-1.5 text-caption font-semibold text-text-secondary">
                  <Icon name="info" className="h-4 w-4 text-text-muted" />
                  <span>{isEs ? "Sin reporte de lesiones cargado" : "No injury report available"}</span>
                </div>
              )}

              {/* Informative Note Badge */}
              <div className="inline-flex items-center gap-2 rounded-[var(--radius-md)] border border-info/30 bg-info/10 px-3 py-1.5 text-caption text-info shadow-soft">
                <Icon name="info" className="h-4 w-4 text-info shrink-0" />
                <span>
                  {isEs
                    ? "Análisis paper trading: Las cuotas de juegos a días futuros son capturas de apertura y se moverán al acercarse el partido."
                    : "Paper trading analysis: Odds for games days away reflect earlier captures and will move as tip-off approaches."}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* CONTROLS & FILTER BAR */}
        {/* ========================================================================= */}
        <div className="border-b border-border-subtle bg-surface-1">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* Left: Days selector & Candidate Toggle */}
              <div className="flex flex-wrap items-center gap-3">
                {/* Window Range Selector */}
                <div className="inline-flex rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-1" role="group" aria-label={isEs ? "Ventana de días" : "Day window"}>
                  {[7, 10, 14].map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={days === d}
                      onClick={() => setDays(d)}
                      className={`inline-flex items-center gap-1 min-h-11 rounded-[var(--radius-md)] px-3 py-1 text-caption font-bold transition ${
                        days === d
                          ? "bg-surface-1 text-info shadow-soft"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {days === d ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                      {d} {isEs ? "días" : "days"}
                    </button>
                  ))}
                </div>

                {/* Candidate Only Toggle */}
                <Switch
                  checked={onlyCandidates}
                  onCheckedChange={setOnlyCandidates}
                  aria-label={isEs ? "Solo Candidatos Paper Bet" : "Candidate Paper Bets Only"}
                  labelLeft={<Icon name="sparkle" className="h-3.5 w-3.5 text-success" />}
                  labelRight={isEs ? "Solo Candidatos Paper Bet" : "Candidate Paper Bets Only"}
                  size="sm"
                />
              </div>

              {/* Right: Team search input */}
              <form role="search" onSubmit={(e) => e.preventDefault()} className="relative w-full md:w-64">
                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder={isEs ? "Filtrar por equipo..." : "Filter by team..."}
                  aria-label={isEs ? "Buscar equipo" : "Search team"}
                  className="w-full rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 min-h-11 py-1.5 pl-9 pr-3 text-base md:text-caption text-text-primary placeholder:text-text-muted focus:border-info/30 focus-visible:ring-1 focus-visible:ring-info/50"
                />
              </form>
            </div>

            {/* Day Filter Chips */}
            {availableDays.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label={isEs ? "Filtro por día" : "Day filter"}>
                <button
                  type="button"
                  aria-pressed={selectedDay === "all"}
                  onClick={() => setSelectedDay("all")}
                  className={`shrink-0 inline-flex items-center gap-1 min-h-11 rounded-[var(--radius-md)] px-3 py-1 text-caption font-semibold transition ${
                    selectedDay === "all"
                      ? "bg-surface-3 text-text-primary"
                      : "bg-surface-2 text-text-primary hover:bg-surface-3"
                  }`}
                >
                  {selectedDay === "all" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  {isEs ? "Todos los días" : "All days"}
                </button>
                {availableDays.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    aria-pressed={selectedDay === d.date}
                    onClick={() => setSelectedDay(d.date)}
                    className={`shrink-0 inline-flex items-center gap-1 min-h-11 rounded-[var(--radius-md)] px-3 py-1 text-caption font-semibold transition ${
                      selectedDay === d.date
                        ? "bg-info text-[var(--text-inverse)]"
                        : "bg-surface-2 text-text-primary hover:bg-surface-3"
                    }`}
                  >
                    {selectedDay === d.date ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    <span>{isEs ? d.es : d.en}</span>
                    <span className="ml-1 opacity-70">
                      {d.date.substring(5)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MAIN CONTENT AREA */}
        {/* ========================================================================= */}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {/* Error State */}
          {error && (
            <div role="alert" className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/10 p-6 text-center space-y-3">
              <Icon name="statusError" className="mx-auto h-8 w-8 text-danger" />
              <p className="text-body font-bold text-danger">{error}</p>
              <button
                type="button"
                onClick={() => fetchWeekData()}
                className="min-h-11 rounded-[var(--radius-lg)] bg-danger px-4 py-2 text-caption font-bold text-[var(--text-inverse)] shadow-soft hover:bg-danger/90"
              >
                {isEs ? "Reintentar" : "Retry"}
              </button>
            </div>
          )}

          {/* Loading Skeletons */}
          {loading && !error && (
            <div className="space-y-8 animate-pulse">
              {[1, 2].map((s) => (
                <div key={s} className="space-y-4">
                  <div className="h-6 w-48 bg-surface-3 rounded-[var(--radius-sm)]" />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {[1, 2].map((c) => (
                      <div
                        key={c}
                        className="h-80 bg-surface-2 border border-border-subtle rounded-[var(--radius-card)] p-6"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && Object.keys(groupedByDay).length === 0 && (
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-12 text-center shadow-soft space-y-4">
              <Icon name="schedule" className="mx-auto h-12 w-12 text-text-muted" />
              <h3 className="text-heading font-bold text-text-primary">
                {isEs ? "No se encontraron partidos" : "No scheduled games found"}
              </h3>
              <p className="max-w-md mx-auto text-caption text-text-secondary">
                {isEs
                  ? "No hay juegos programados que coincidan con los filtros seleccionados para este período."
                  : "There are no scheduled games matching the selected filters for this time window."}
              </p>
              {(teamSearch || selectedDay !== "all" || onlyCandidates) && (
                <button
                  type="button"
                  onClick={() => {
                    setTeamSearch("");
                    setSelectedDay("all");
                    setOnlyCandidates(false);
                  }}
                  className="min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-4 py-2 text-caption font-bold text-text-primary hover:bg-surface-2"
                >
                  {isEs ? "Limpiar filtros" : "Clear filters"}
                </button>
              )}
            </div>
          )}

          {/* Render Days as Sections */}
          {!loading &&
            !error &&
            Object.entries(groupedByDay).map(([dayDate, dayGames]) => {
              const dayNameEn = dayGames[0]?.day_name || "";
              const dayNameEs = dayGames[0]?.day_name_es || "";

              return (
                <section key={dayDate} className="mb-10 space-y-4">
                  {/* Day Header */}
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-info/10 text-info font-bold">
                        <Icon name="schedule" className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-body sm:text-heading font-black text-text-primary">
                          {isEs ? dayNameEs : dayNameEn} • {dayDate}
                        </h2>
                      </div>
                    </div>
                    <span className="rounded-full bg-surface-2 px-3 py-1 text-caption font-bold text-text-secondary">
                      {dayGames.length} {dayGames.length === 1 ? (isEs ? "partido" : "game") : isEs ? "partidos" : "games"}
                    </span>
                  </div>

                  {/* Grid of Game Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {dayGames.map((game) => (
                      <GameCard
                        key={game.game_id}
                        game={game}
                        isEs={isEs}
                        expanded={expandedState[game.game_id] || {}}
                        onToggleDrawer={(type) => toggleDrawer(game.game_id, type)}
                        formatReason={formatReason}
                        formatQuoteAge={formatQuoteAge}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
        </div>
      </main>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Sub-components: GameCard
// -----------------------------------------------------------------------------

interface GameCardProps {
  game: WeekGameItem;
  isEs: boolean;
  expanded: { home?: boolean; away?: boolean; challengers?: boolean };
  onToggleDrawer: (type: "home" | "away" | "challengers") => void;
  formatReason: (reason: string) => string;
  formatQuoteAge: (min: number | null | undefined) => string;
}

function GameCard({
  game,
  isEs,
  expanded,
  onToggleDrawer,
  formatReason,
  formatQuoteAge,
}: GameCardProps) {
  const { home_team, away_team, champion_prediction, challenger_predictions, home_market, away_market } = game;

  // Determine overall candidate badge
  const hasHomeCandidate = home_market.would_qualify;
  const hasAwayCandidate = away_market.would_qualify;
  const isCandidate = hasHomeCandidate || hasAwayCandidate;

  // Top-line candidate message
  let badgeLabel = isEs ? "Sin apuesta" : "No bet";
  let badgeClass = "bg-surface-2 text-text-secondary border-border-subtle";
  let candidateDetail = "";

  if (hasHomeCandidate) {
    badgeLabel = isEs
      ? `Candidato: ${home_team.abbreviation}`
      : `Candidate: ${home_team.abbreviation}`;
    badgeClass = "bg-success/10 text-success border-success/30";
    candidateDetail = `EV: +${((home_market.ev || 0) * 100).toFixed(1)}% • ${home_market.best_book?.toUpperCase()}`;
  } else if (hasAwayCandidate) {
    badgeLabel = isEs
      ? `Candidato: ${away_team.abbreviation}`
      : `Candidate: ${away_team.abbreviation}`;
    badgeClass = "bg-success/10 text-success border-success/30";
    candidateDetail = `EV: +${((away_market.ev || 0) * 100).toFixed(1)}% • ${away_market.best_book?.toUpperCase()}`;
  } else {
    candidateDetail = formatReason(home_market.reason);
  }

  // Probabilities for bars
  const pHomeModel = champion_prediction ? champion_prediction.p_home : null;
  const pAwayModel = champion_prediction ? champion_prediction.p_away : null;
  const pHomeFair = home_market.fair_prob;
  const pAwayFair = away_market.fair_prob;

  return (
    <div className="flex flex-col rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 shadow-soft transition hover:border-border-subtle">
      {/* Top Header: Tip-off + Badges */}
      <div className="flex items-center justify-between border-b border-border-subtle pb-3 gap-2">
        <div className="flex items-center gap-2 text-caption font-bold text-text-secondary">
          <Icon name="clock" className="h-3.5 w-3.5 text-text-muted" />
          <span>{game.local_time} CST</span>
          {champion_prediction && (
            <span className="rounded-[var(--radius-sm)] bg-info/10 px-2 py-0.5 text-caption font-extrabold text-info">
              {champion_prediction.projected_margin >= 0
                ? `${home_team.abbreviation} +${champion_prediction.projected_margin.toFixed(1)} pts`
                : `${away_team.abbreviation} +${Math.abs(champion_prediction.projected_margin).toFixed(1)} pts`}
            </span>
          )}
        </div>

        {/* Candidate / No Bet Badge */}
        <div className="flex items-center gap-1.5">
          <span
            title={candidateDetail}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-caption font-black shadow-soft ${badgeClass}`}
          >
            {isCandidate ? (
              <Icon name="statusOk" className="h-3 w-3 text-success" />
            ) : (
              <Icon name="statusNegative" className="h-3 w-3 text-text-muted" />
            )}
            <span>{badgeLabel}</span>
          </span>
        </div>
      </div>

      {/* Matchup Header: Teams & Projections */}
      <div className="grid grid-cols-2 gap-4 py-4 border-b border-border-subtle">
        {/* Away Team */}
        <div className="flex items-center gap-3">
          <TeamLogo
            teamId={away_team.id}
            abbreviation={away_team.abbreviation}
            teamName={away_team.name}
            size={42}
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-body font-black text-text-primary">
                {away_team.abbreviation}
              </span>
              <span className="text-caption uppercase font-bold text-text-muted">
                {isEs ? "Visita" : "Away"}
              </span>
            </div>
            <p className="text-caption text-text-secondary truncate max-w-[120px] sm:max-w-[160px]">
              {away_team.name}
            </p>
          </div>
        </div>

        {/* Home Team */}
        <div className="flex items-center justify-end gap-3 text-right">
          <div>
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-caption uppercase font-bold text-text-muted">
                {isEs ? "Local" : "Home"}
              </span>
              <span className="text-body font-black text-text-primary">
                {home_team.abbreviation}
              </span>
            </div>
            <p className="text-caption text-text-secondary truncate max-w-[120px] sm:max-w-[160px]">
              {home_team.name}
            </p>
          </div>
          <TeamLogo
            teamId={home_team.id}
            abbreviation={home_team.abbreviation}
            teamName={home_team.name}
            size={42}
          />
        </div>
      </div>

      {/* Probability Comparison: Model vs Market */}
      <div className="py-4 space-y-3 border-b border-border-subtle">
        {/* Model Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-caption font-bold text-text-secondary">
            <span>
              {away_team.abbreviation} {pAwayModel != null ? `${(pAwayModel * 100).toFixed(1)}%` : "-"}
            </span>
            <span className="text-caption font-extrabold text-info">
              {isEs ? "Modelo Campeón (Elo)" : "Champion Model (Elo)"}
            </span>
            <span>
              {pHomeModel != null ? `${(pHomeModel * 100).toFixed(1)}%` : "-"} {home_team.abbreviation}
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full bg-surface-2 overflow-hidden flex"
            role="img"
            aria-label={`${isEs ? "Modelo" : "Model"}: ${away_team.abbreviation} ${pAwayModel != null ? `${(pAwayModel * 100).toFixed(1)}%` : "-"}, ${home_team.abbreviation} ${pHomeModel != null ? `${(pHomeModel * 100).toFixed(1)}%` : "-"}`}
          >
            <div
              className="bg-info"
              style={{ width: `${(pAwayModel || 0.5) * 100}%` }}
              title={`${away_team.abbreviation}: ${((pAwayModel || 0) * 100).toFixed(1)}%`}
            />
            <div
              className="bg-accent"
              style={{ width: `${(pHomeModel || 0.5) * 100}%` }}
              title={`${home_team.abbreviation}: ${((pHomeModel || 0) * 100).toFixed(1)}%`}
            />
          </div>
          <div className="flex items-center gap-3 text-caption text-text-secondary">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-info" aria-hidden="true" />{away_team.abbreviation}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />{home_team.abbreviation}</span>
          </div>
        </div>

        {/* Pinnacle Market Close Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-caption font-semibold text-text-secondary">
            <span>
              {away_team.abbreviation} {pAwayFair != null ? `${(pAwayFair * 100).toFixed(1)}%` : "-"}
            </span>
            <span className="text-caption font-bold text-text-muted">
              {isEs ? "Mercado Sharp (Pinnacle devig)" : "Sharp Market (Pinnacle devig)"}
            </span>
            <span>
              {pHomeFair != null ? `${(pHomeFair * 100).toFixed(1)}%` : "-"} {home_team.abbreviation}
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden flex"
            role="img"
            aria-label={`${isEs ? "Mercado" : "Market"}: ${away_team.abbreviation} ${pAwayFair != null ? `${(pAwayFair * 100).toFixed(1)}%` : "-"}, ${home_team.abbreviation} ${pHomeFair != null ? `${(pHomeFair * 100).toFixed(1)}%` : "-"}`}
          >
            {pAwayFair != null && pHomeFair != null ? (
              <>
                <div className="bg-info/60" style={{ width: `${pAwayFair * 100}%` }} />
                <div className="bg-accent/60" style={{ width: `${pHomeFair * 100}%` }} />
              </>
            ) : (
              <div className="w-full bg-surface-3" />
            )}
          </div>
        </div>
      </div>

      {/* Side Markets: Best Quotes, Edge, and Badges */}
      <div className="grid grid-cols-2 gap-3 py-3 border-b border-border-subtle">
        {/* Away Market */}
        <SideMarketCard
          teamAbbr={away_team.abbreviation}
          market={away_market}
          isEs={isEs}
          formatQuoteAge={formatQuoteAge}
          formatReason={formatReason}
        />

        {/* Home Market */}
        <SideMarketCard
          teamAbbr={home_team.abbreviation}
          market={home_market}
          isEs={isEs}
          formatQuoteAge={formatQuoteAge}
          formatReason={formatReason}
        />
      </div>

      {/* Accordions: Injuries Drawer & Challengers */}
      <div className="pt-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          {/* Away Injuries Toggle */}
          <button
            type="button"
            onClick={() => onToggleDrawer("away")}
            aria-expanded={expanded.away}
            className="flex-1 min-h-11 inline-flex items-center justify-between rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1.5 text-caption font-bold text-text-primary hover:bg-surface-3 transition"
          >
            <div className="flex items-center gap-1.5 truncate">
              <Icon name="risk" className="h-3.5 w-3.5 text-danger shrink-0" />
              <span className="truncate">
                {away_team.abbreviation}: {away_team.injuries.entries.length}{" "}
                {isEs ? "bajas" : "out"}
              </span>
            </div>
            {expanded.away ? (
              <Icon name="chevronUp" className="h-3.5 w-3.5 text-text-muted" />
            ) : (
              <Icon name="chevronDown" className="h-3.5 w-3.5 text-text-muted" />
            )}
          </button>

          {/* Home Injuries Toggle */}
          <button
            type="button"
            onClick={() => onToggleDrawer("home")}
            aria-expanded={expanded.home}
            className="flex-1 min-h-11 inline-flex items-center justify-between rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1.5 text-caption font-bold text-text-primary hover:bg-surface-3 transition"
          >
            <div className="flex items-center gap-1.5 truncate">
              <Icon name="risk" className="h-3.5 w-3.5 text-danger shrink-0" />
              <span className="truncate">
                {home_team.abbreviation}: {home_team.injuries.entries.length}{" "}
                {isEs ? "bajas" : "out"}
              </span>
            </div>
            {expanded.home ? (
              <Icon name="chevronUp" className="h-3.5 w-3.5 text-text-muted" />
            ) : (
              <Icon name="chevronDown" className="h-3.5 w-3.5 text-text-muted" />
            )}
          </button>
        </div>

        {/* Challengers Toggle (if present) */}
        {challenger_predictions.length > 0 && (
          <button
            type="button"
            onClick={() => onToggleDrawer("challengers")}
            aria-expanded={expanded.challengers}
            className="w-full min-h-11 inline-flex items-center justify-between rounded-[var(--radius-lg)] border border-accent/30 bg-accent/10 px-3 py-1 text-caption font-bold text-accent hover:bg-accent/15 transition"
          >
            <span className="flex items-center gap-1.5">
              <Icon name="percent" className="h-3.5 w-3.5 text-accent" />
              <span>
                {isEs ? "Modelos Retadores en Shadow" : "Shadow Challenger Models"} (
                {challenger_predictions.length})
              </span>
            </span>
            {expanded.challengers ? (
              <Icon name="chevronUp" className="h-3.5 w-3.5 text-accent" />
            ) : (
              <Icon name="chevronDown" className="h-3.5 w-3.5 text-accent" />
            )}
          </button>
        )}

        {/* Drawer Content: Away Injuries */}
        {expanded.away && (
          <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-3 space-y-2 animate-in fade-in duration-200">
            <h4 className="text-caption font-black text-text-primary">
              {away_team.name} ({away_team.abbreviation}) - {isEs ? "Bajas Reportadas" : "Injuries"}
            </h4>
            <InjuryEntriesList
              entries={away_team.injuries.entries}
              isEs={isEs}
            />
          </div>
        )}

        {/* Drawer Content: Home Injuries */}
        {expanded.home && (
          <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-3 space-y-2 animate-in fade-in duration-200">
            <h4 className="text-caption font-black text-text-primary">
              {home_team.name} ({home_team.abbreviation}) - {isEs ? "Bajas Reportadas" : "Injuries"}
            </h4>
            <InjuryEntriesList
              entries={home_team.injuries.entries}
              isEs={isEs}
            />
          </div>
        )}

        {/* Drawer Content: Challengers */}
        {expanded.challengers && (
          <div className="rounded-[var(--radius-lg)] border border-accent/30 bg-accent/10 p-3 space-y-2 animate-in fade-in duration-200">
            <h4 className="text-caption font-black text-accent">
              {isEs ? "Predicciones de Retadores" : "Challenger Model Predictions"}
            </h4>
            <div className="space-y-1.5">
              {challenger_predictions.map((cp) => (
                <div
                  key={cp.model_id}
                  className="flex items-center justify-between rounded-[var(--radius-md)] bg-surface-1 p-2 text-caption border border-accent/30 shadow-soft"
                >
                  <div>
                    <span className="font-extrabold text-text-primary">
                      {cp.model_name}
                    </span>
                    <span className="text-caption text-text-muted ml-1">
                      v{cp.model_version}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-semibold text-text-primary">
                    <span>
                      {away_team.abbreviation} {(cp.p_away * 100).toFixed(1)}%
                    </span>
                    <span className="text-text-muted">•</span>
                    <span>
                      {home_team.abbreviation} {(cp.p_home * 100).toFixed(1)}%
                    </span>
                    {cp.projected_margin != null && (
                      <span className="text-caption bg-accent/10 text-accent px-1.5 py-0.5 rounded-[var(--radius-xs)] font-mono font-bold">
                        {cp.projected_margin >= 0 ? `+${cp.projected_margin}` : cp.projected_margin}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Sub-components: SideMarketCard
// -----------------------------------------------------------------------------

interface SideMarketCardProps {
  teamAbbr: string;
  market: SideMarketView;
  isEs: boolean;
  formatQuoteAge: (min: number | null | undefined) => string;
  formatReason: (reason: string) => string;
}

function SideMarketCard({
  teamAbbr,
  market,
  isEs,
  formatQuoteAge,
  formatReason,
}: SideMarketCardProps) {
  const isCandidate = market.would_qualify;
  const edgePp = market.edge != null ? market.edge * 100 : null;

  return (
    <div
      className={`rounded-[var(--radius-lg)] border p-3 flex flex-col justify-between space-y-2 ${
        isCandidate
          ? "border-success/30 bg-success/10"
          : "border-border-subtle bg-surface-2"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-caption font-black text-text-primary">
          {teamAbbr} {isEs ? "Moneyline" : "Moneyline"}
        </span>
        {isCandidate ? (
          <span className="rounded-[var(--radius-sm)] bg-success/10 px-1.5 py-0.5 text-caption font-black text-success">
            +EV
          </span>
        ) : (
          <span className="text-caption font-bold text-text-muted">
            {market.reason === "ok" ? "OK" : formatReason(market.reason)}
          </span>
        )}
      </div>

      {/* Best Price & Bookmaker */}
      <div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-body font-black text-text-primary">
            {market.best_price ? market.best_price.toFixed(2) : "-"}
          </span>
          {market.best_price_american != null && (
            <span className="text-caption font-mono text-text-secondary">
              ({market.best_price_american > 0 ? `+${market.best_price_american}` : market.best_price_american})
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-caption text-text-secondary">
          <span className="font-extrabold uppercase text-text-primary">
            {market.best_book || (isEs ? "Sin cuota" : "No quote")}
          </span>
          {market.quote_age_minutes != null && (
            <span
              className={`font-medium ${
                market.quote_age_minutes > 360 ? "text-warning font-bold" : "text-text-muted"
              }`}
            >
              • {formatQuoteAge(market.quote_age_minutes)}
            </span>
          )}
        </div>
      </div>

      {/* Edge & EV */}
      <div className="pt-1 border-t border-border-subtle flex items-center justify-between text-caption">
        <span className="text-text-secondary">{isEs ? "Ventaja:" : "Edge:"}</span>
        <span
          className={`font-black ${
            edgePp != null && edgePp >= 2.0
              ? "text-success"
              : edgePp != null && edgePp > 0
              ? "text-text-primary"
              : "text-text-muted"
          }`}
        >
          {edgePp != null ? `${edgePp >= 0 ? "+" : ""}${edgePp.toFixed(1)} pp` : "-"}
        </span>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Sub-components: InjuryEntriesList
// -----------------------------------------------------------------------------

function InjuryEntriesList({
  entries,
  isEs,
}: {
  entries: TeamInjuryEntry[];
  isEs: boolean;
}) {
  if (entries.length === 0) {
    return (
      <p className="text-caption text-text-secondary italic">
        {isEs ? "Sin jugadores no disponibles reportados." : "No unavailable players reported."}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {entries.map((ent, idx) => {
        const isOut = ent.status.toLowerCase().includes("out");
        const isDoubtful = ent.status.toLowerCase().includes("doubt");

        const badgeClass = isOut
          ? "bg-danger/10 text-danger border-danger/30"
          : isDoubtful
          ? "bg-warning/10 text-warning border-warning/30"
          : "bg-warning/10 text-warning border-warning/30";

        return (
          <div
            key={`${ent.player_name}-${idx}`}
            className="flex items-start justify-between rounded-[var(--radius-md)] bg-surface-1 p-2 text-caption border border-border-subtle shadow-soft gap-2"
          >
            <div className="space-y-0.5">
              <p className="font-bold text-text-primary">{ent.player_name}</p>
              {ent.reason && (
                <p className="text-caption text-text-secondary leading-tight">
                  {ent.reason}
                </p>
              )}
            </div>
            <div className="text-right shrink-0">
              <span
                className={`inline-block rounded-[var(--radius-xs)] px-1.5 py-0.5 text-caption font-black border ${badgeClass}`}
              >
                {ent.status}
              </span>
              {ent.impact != null && ent.impact >= 0.5 && (
                <p
                  className="text-caption font-mono font-bold text-danger mt-0.5"
                  title={
                    isEs
                      ? "Puntos de margen estimados que pierde el equipo sin este jugador (modelo de lesiones)"
                      : "Estimated margin points the team loses without this player (injury model)"
                  }
                >
                  ≈ −{ent.impact.toFixed(1)} pts
                </p>
              )}
              {ent.availability_prob != null && (
                <p className="text-caption font-mono text-text-muted mt-0.5">
                  {Math.round(ent.availability_prob * 100)}% prob
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
