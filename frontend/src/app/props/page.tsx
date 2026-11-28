"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { usePreferences } from "@/context/PreferencesContext";
import {
  getTodayProps,
  runPropsAnalysis,
  getPaperSummary,
  type TodayPropsResponse,
  type PropsShadowSummaryResponse,
} from "@/lib/api";
import { Icon } from "@/components/icons/registry";

import { PropsHeader } from "@/components/props/PropsHeader";
import {
  PropsFilterBar,
  type StatCategory,
  type SortOption,
  type ViewMode,
} from "@/components/props/PropsFilterBar";
import { PropCard } from "@/components/props/PropCard";
import { PropTableRow } from "@/components/props/PropTableRow";
import { PropsSkeleton } from "@/components/props/PropsSkeleton";
import { PropsEmptyState } from "@/components/props/PropsEmptyState";
import { InjuryNoticeBanner } from "@/components/props/InjuryNoticeBanner";
import { PropsQuotaAlert } from "@/components/props/PropsQuotaAlert";
import { ExperimentalBanner } from "@/components/props/ExperimentalBanner";

const VALID_CATEGORIES: StatCategory[] = ["ALL", "POINTS", "REBOUNDS", "ASSISTS", "PRA"];
const VALID_SORTS: SortOption[] = ["EV_DESC", "EDGE_DESC", "LINE_DESC"];

function PropsPageContent() {
  const { language, t } = usePreferences();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [data, setData] = useState<TodayPropsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  // Live shadow evaluation of the props model vs the bookmaker (drives the experimental banner)
  const [shadow, setShadow] = useState<PropsShadowSummaryResponse | null>(null);
  const [shadowLoading, setShadowLoading] = useState<boolean>(true);

  // Screen reader aria-live announcements
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

  // URL-synchronized Filter State
  const initialCat = (searchParams.get("cat")?.toUpperCase() as StatCategory) || "ALL";
  const [selectedCategory, setSelectedCategory] = useState<StatCategory>(
    VALID_CATEGORIES.includes(initialCat) ? initialCat : "ALL"
  );

  const initialVal = searchParams.get("val");
  const [onlyValuePicks, setOnlyValuePicks] = useState<boolean>(
    initialVal === "1" || initialVal === "true"
  );

  const [searchQuery, setSearchQuery] = useState<string>(
    searchParams.get("q") || ""
  );

  const initialSort = (searchParams.get("sort") as SortOption) || "EV_DESC";
  const [sortBy, setSortBy] = useState<SortOption>(
    VALID_SORTS.includes(initialSort) ? initialSort : "EV_DESC"
  );

  const initialView = searchParams.get("view");
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialView === "table" ? "table" : "cards"
  );

  // On-demand AI Analysis & Telegram dispatch state
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [sendTelegram, setSendTelegram] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isEs = language === "es";

  // Debounced URL state updater
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const syncStateToUrl = useCallback(
    (updates: {
      cat?: StatCategory;
      val?: boolean;
      q?: string;
      sort?: SortOption;
      view?: ViewMode;
    }) => {
      const currentCat = updates.cat !== undefined ? updates.cat : selectedCategory;
      const currentVal = updates.val !== undefined ? updates.val : onlyValuePicks;
      const currentQ = updates.q !== undefined ? updates.q : searchQuery;
      const currentSort = updates.sort !== undefined ? updates.sort : sortBy;
      const currentView = updates.view !== undefined ? updates.view : viewMode;

      const params = new URLSearchParams();
      if (currentCat !== "ALL") params.set("cat", currentCat);
      if (currentVal) params.set("val", "1");
      if (currentQ.trim()) params.set("q", currentQ.trim());
      if (currentSort !== "EV_DESC") params.set("sort", currentSort);
      if (currentView !== "cards") params.set("view", currentView);

      const qs = params.toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      router.replace(target, { scroll: false });
    },
    [selectedCategory, onlyValuePicks, searchQuery, sortBy, viewMode, pathname, router]
  );

  // Synchronize state when browser back/forward buttons are pressed
  useEffect(() => {
    const cat = (searchParams.get("cat")?.toUpperCase() as StatCategory) || "ALL";
    if (VALID_CATEGORIES.includes(cat) && cat !== selectedCategory) {
      setSelectedCategory(cat);
    }

    const val = searchParams.get("val") === "1" || searchParams.get("val") === "true";
    if (val !== onlyValuePicks) {
      setOnlyValuePicks(val);
    }

    const q = searchParams.get("q") || "";
    if (q !== searchQuery) {
      setSearchQuery(q);
    }

    const sort = (searchParams.get("sort") as SortOption) || "EV_DESC";
    if (VALID_SORTS.includes(sort) && sort !== sortBy) {
      setSortBy(sort);
    }

    const view = searchParams.get("view") === "table" ? "table" : "cards";
    if (view !== viewMode) {
      setViewMode(view);
    }
  }, [searchParams, selectedCategory, onlyValuePicks, searchQuery, sortBy, viewMode]);

  // Handlers for filter bar with immediate state update and URL sync
  const handleCategoryChange = (cat: StatCategory) => {
    setSelectedCategory(cat);
    syncStateToUrl({ cat });
  };

  const handleOnlyValueToggle = (val: boolean) => {
    setOnlyValuePicks(val);
    syncStateToUrl({ val });
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      syncStateToUrl({ q });
    }, 300);
  };

  const handleSortChange = (sort: SortOption) => {
    setSortBy(sort);
    syncStateToUrl({ sort });
  };

  const handleViewModeChange = (view: ViewMode) => {
    setViewMode(view);
    syncStateToUrl({ view });
  };

  const handleResetFilters = () => {
    setSelectedCategory("ALL");
    setOnlyValuePicks(false);
    setSearchQuery("");
    setSortBy("EV_DESC");
    syncStateToUrl({ cat: "ALL", val: false, q: "", sort: "EV_DESC" });
  };

  // Data fetching logic
  const loadPropsData = useCallback(async (forceRefresh: boolean = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    setQuotaError(null);

    try {
      const res = await getTodayProps({ refresh: forceRefresh });
      setData(res);
      setLiveAnnouncement(
        isEs
          ? `Proyecciones cargadas: ${res.total_props} props disponibles, ${res.value_picks_count} con EV del modelo positivo (sin validar).`
          : `Projections loaded: ${res.total_props} props available, ${res.value_picks_count} with positive model EV (unvalidated).`
      );
    } catch (err: unknown) {
      console.error("Error loading NBA props:", err);
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("429") ||
        msg.toLowerCase().includes("quota") ||
        msg.toLowerCase().includes("credit guard") ||
        msg.toLowerCase().includes("insufficient")
      ) {
        setQuotaError(msg);
        setLiveAnnouncement(
          isEs
            ? "Actualización pausada por límite de seguridad de créditos."
            : "Refresh paused by API credit guard."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : isEs
            ? "No se pudieron cargar las proyecciones de props."
            : "Failed to load player props projections."
        );
        setLiveAnnouncement(
          isEs ? "Error al cargar props." : "Error loading props."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isEs]);

  const handleRunAnalysis = async () => {
    setAnalyzing(true);
    setError(null);
    setQuotaError(null);

    try {
      const res = await runPropsAnalysis({ send_telegram: sendTelegram });
      setData(res);
      const successMsg =
        res.total_props === 0
          ? isEs
            ? "Análisis completado, pero no hay líneas en vivo publicadas: no se generaron props."
            : "Analysis complete, but no live lines are posted: no props were generated."
          : isEs
          ? `¡Análisis completado! Se generaron ${res.total_props} props (${res.value_picks_count} con EV del modelo > 0, sin validar).${sendTelegram ? " Reporte despachado a Telegram." : ""}`
          : `Analysis complete! Generated ${res.total_props} props (${res.value_picks_count} with model EV > 0, unvalidated).${sendTelegram ? " Dispatched to Telegram." : ""}`;

      setToastMessage(successMsg);
      setLiveAnnouncement(successMsg);
      setTimeout(() => setToastMessage(null), 7000);
    } catch (err: unknown) {
      console.error("Error running props analysis:", err);
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("429") ||
        msg.toLowerCase().includes("quota") ||
        msg.toLowerCase().includes("credit guard") ||
        msg.toLowerCase().includes("insufficient")
      ) {
        setQuotaError(msg);
        setLiveAnnouncement(
          isEs
            ? "Análisis pausado para proteger los créditos mensuales de The Odds API."
            : "Analysis paused to protect monthly Odds API credits."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : isEs
            ? "No se pudo completar el análisis con Gemini AI."
            : "Failed to run AI props analysis."
        );
        setLiveAnnouncement(
          isEs ? "Error al ejecutar análisis IA." : "Failed to run AI analysis."
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    loadPropsData();
  }, [loadPropsData]);

  useEffect(() => {
    let cancelled = false;
    getPaperSummary()
      .then((res) => {
        if (!cancelled) setShadow(res.props_shadow ?? null);
      })
      .catch((err) => {
        // The banner falls back to its qualitative wording; never invent figures.
        console.warn("Props shadow evaluation unavailable:", err);
      })
      .finally(() => {
        if (!cancelled) setShadowLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Filter and sort props items
  const filteredItems = useMemo(() => {
    if (!data || !data.items) return [];

    return data.items
      .filter((item) => {
        // Category filter
        if (selectedCategory !== "ALL") {
          const st = item.stat_type.toUpperCase();
          if (selectedCategory === "POINTS" && st !== "PTS") return false;
          if (selectedCategory === "REBOUNDS" && st !== "REB") return false;
          if (selectedCategory === "ASSISTS" && st !== "AST") return false;
          if (selectedCategory === "PRA" && st !== "PRA") return false;
        }

        // Value picks only
        if (onlyValuePicks && item.expected_value_pct <= 0) {
          return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchPlayer = item.player_name.toLowerCase().includes(q);
          const matchTeam = item.team.toLowerCase().includes(q);
          if (!matchPlayer && !matchTeam) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "EV_DESC") {
          return b.expected_value_pct - a.expected_value_pct;
        }
        if (sortBy === "EDGE_DESC") {
          return b.edge_pct - a.edge_pct;
        }
        if (sortBy === "LINE_DESC") {
          return b.line - a.line;
        }
        return 0;
      });
  }, [data, selectedCategory, onlyValuePicks, searchQuery, sortBy]);

  // Determine empty states
  const hasNoLiveLines =
    !!data && data.total_props === 0 && data.odds_source.toLowerCase().includes("sin líneas en vivo");

  const hasBaselinesUnavailable =
    !!data && data.baselines_available === false;

  const isStandbyQuota =
    !!data && data.total_props === 0 && !hasNoLiveLines && !hasBaselinesUnavailable;

  const isFilterEmpty =
    !!data && data.total_props > 0 && filteredItems.length === 0;

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      {/* Screen reader live region */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      {/* Main Container offset for desktop sidebar */}
      <div className="flex flex-col min-h-screen">
        {/* ========================================================================= */}
        {/* HERO HEADER SECTION */}
        {/* ========================================================================= */}
        <PropsHeader
          stale={data?.stale}
          age={data?.age}
          date={data?.date}
          onRefresh={() => loadPropsData(true)}
          isRefreshing={refreshing}
          onRunAnalysis={handleRunAnalysis}
          isAnalyzing={analyzing}
          hasProps={Boolean(data && data.total_props > 0)}
          sendTelegram={sendTelegram}
          onToggleSendTelegram={setSendTelegram}
        />

        {/* ========================================================================= */}
        {/* ALERT & NOTIFICATION BANNERS */}
        {/* ========================================================================= */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-4 w-full">
          {/* Permanent "experimental, not validated" warning (intentionally not dismissable) */}
          <ExperimentalBanner shadow={shadow} loading={shadowLoading} />

          {/* Toast Message */}
          {toastMessage && (
            <div
              role="alert"
              className="rounded-[var(--radius-card)] border border-success/30 bg-success/10 p-4 shadow-soft flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2"
            >
              <div className="flex items-center gap-3 text-caption sm:text-body font-bold text-success">
                <Icon name="statusOk" className="h-5 w-5 text-success shrink-0" />
                <span>{toastMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                aria-label={isEs ? "Cerrar notificación" : "Close notification"}
                className="text-success hover:text-success text-caption font-bold px-2 py-1 rounded-[var(--radius-md)] hover:bg-success/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* HTTP 429 Quota Guard Alert */}
          {quotaError && (
            <PropsQuotaAlert
              message={quotaError}
              onRetry={() => loadPropsData(true)}
              onDismiss={() => setQuotaError(null)}
            />
          )}

          {/* Injury Information Honest State Banner */}
          {data?.injury_report && (
            <InjuryNoticeBanner injuryReport={data.injury_report} />
          )}

          {/* Active Simulation Progress Banner */}
          {analyzing && (
            <div
              role="status"
              className="rounded-[var(--radius-xl)] border border-accent/30 bg-gradient-to-r from-accent/10 via-warning/10 to-accent/10 p-6 shadow-soft flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in"
            >
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-[var(--radius-card)] bg-accent text-text-inverse flex items-center justify-center shadow-soft shrink-0 animate-pulse">
                  <Icon name="energy" className="h-6 w-6 text-warning fill-warning/30" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-body sm:text-body font-black text-text-primary">
                    {isEs
                      ? "Simulaciones Monte Carlo & Análisis Gemini en Ejecución"
                      : "Monte Carlo Simulations & Gemini Analysis Running"}
                  </h3>
                  <p className="text-caption text-text-secondary font-medium">
                    {isEs
                      ? "Consultando The Odds API en vivo, computando 10,000 iteraciones Binomial Negativa por jugador y evaluando Expected Value (+EV)..."
                      : "Querying The Odds API live, computing 10,000 iterations per player, and evaluating +EV edges..."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 px-4 py-2 rounded-[var(--radius-card)] bg-surface-1/90 border border-accent/30 text-caption font-bold text-accent shrink-0 shadow-soft">
                <Icon name="refresh" className="h-4 w-4 animate-spin text-accent" />
                <span>{isEs ? "Calculando distribuciones..." : "Computing distributions..."}</span>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* MAIN BODY AREA */}
        {/* ========================================================================= */}
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8 w-full flex-1">
          {/* Intelligence Meta Metrics Cards */}
          {data && (
            <section
              aria-label={isEs ? "Métricas generales del slate" : "Slate summary metrics"}
              className="grid grid-cols-2 sm:grid-cols-4 gap-4"
            >
              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                <div className="flex items-center gap-2 text-caption font-semibold text-text-muted mb-1">
                  <Icon name="clock" className="h-3.5 w-3.5 text-text-muted" />
                  <span>{isEs ? "Fecha del Slate" : "Slate Date"}</span>
                </div>
                <div className="text-body font-black text-text-primary tabular-nums">
                  {data.date}
                </div>
              </div>

              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                <div className="flex items-center gap-2 text-caption font-semibold text-text-muted mb-1">
                  <Icon name="engine" className="h-3.5 w-3.5 text-accent" />
                  <span>{isEs ? "Motor de Simulación" : "Simulation Engine"}</span>
                </div>
                <div className="text-body font-black text-accent truncate">
                  {data.ai_engine}
                </div>
              </div>

              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                <div className="flex items-center gap-2 text-caption font-semibold text-text-muted mb-1">
                  <Icon name="layers" className="h-3.5 w-3.5 text-info" />
                  <span>{isEs ? "Props Analizados" : "Analyzed Props"}</span>
                </div>
                <div className="text-body font-black text-text-primary tabular-nums">
                  {data.total_props}
                </div>
              </div>

              <div className="rounded-[var(--radius-card)] border border-success/30 bg-success/10 p-4 shadow-soft">
                <div className="flex items-center gap-2 text-caption font-semibold text-success mb-1">
                  <Icon name="hot" className="h-3.5 w-3.5 text-success" />
                  <span>{isEs ? "EV del modelo > 0 (sin validar)" : "Model EV > 0 (unvalidated)"}</span>
                </div>
                <div className="text-body font-black text-success flex items-center gap-1.5 tabular-nums">
                  <span>{data.value_picks_count}</span>
                  <span className="text-caption font-medium text-success">
                    {isEs ? "props" : "props"}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Filter Bar */}
          <PropsFilterBar
            selectedCategory={selectedCategory}
            onSelectCategory={handleCategoryChange}
            onlyValuePicks={onlyValuePicks}
            onToggleOnlyValue={handleOnlyValueToggle}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            sortBy={sortBy}
            onSortChange={handleSortChange}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            totalFilteredCount={filteredItems.length}
          />

          {/* Loading Skeleton */}
          {loading && <PropsSkeleton />}

          {/* Error State with Retry Button */}
          {error && !loading && !quotaError && (
            <div
              role="alert"
              className="rounded-[var(--radius-xl)] border border-danger/30 bg-danger/10 p-8 text-center space-y-4 max-w-lg mx-auto shadow-soft"
            >
              <div className="h-14 w-14 rounded-[var(--radius-card)] bg-danger/10 text-danger flex items-center justify-center mx-auto">
                <Icon name="statusError" className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-body sm:text-heading font-black text-danger">
                  {isEs ? "Error al cargar props" : "Error loading props"}
                </h3>
                <p className="text-caption text-danger leading-relaxed">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => loadPropsData(true)}
                className="px-5 py-2.5 rounded-[var(--radius-card)] bg-danger text-text-inverse text-caption font-bold hover:bg-danger transition-colors inline-flex items-center gap-2 shadow-soft cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50"
              >
                <Icon name="refresh" className="h-3.5 w-3.5" />
                <span>{isEs ? "Reintentar carga" : "Retry load"}</span>
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* EMPTY STATES */}
          {/* ========================================================================= */}
          {!loading && !error && !quotaError && !analyzing && (
            <>
              {/* 1. Baselines Unavailable (Data Honesty) */}
              {hasBaselinesUnavailable && (
                <PropsEmptyState
                  type="NO_BASELINES"
                  onRunAnalysis={handleRunAnalysis}
                  isAnalyzing={analyzing}
                />
              )}

              {/* 2. No Live Lines Posted */}
              {!hasBaselinesUnavailable && hasNoLiveLines && (
                <PropsEmptyState
                  type="NO_LIVE_LINES"
                  onRunAnalysis={handleRunAnalysis}
                  isAnalyzing={analyzing}
                />
              )}

              {/* 3. Standby Quota Protection Mode */}
              {!hasBaselinesUnavailable && !hasNoLiveLines && isStandbyQuota && (
                <PropsEmptyState
                  type="STANDBY_QUOTA"
                  slateSummary={data?.slate_summary}
                  onRunAnalysis={handleRunAnalysis}
                  isAnalyzing={analyzing}
                />
              )}

              {/* 4. Filter Empty State */}
              {!hasBaselinesUnavailable && !hasNoLiveLines && !isStandbyQuota && isFilterEmpty && (
                <PropsEmptyState
                  type="FILTER_EMPTY"
                  onClearFilters={handleResetFilters}
                  activeFiltersDesc={{
                    category: selectedCategory,
                    onlyValue: onlyValuePicks,
                    searchQuery: searchQuery,
                  }}
                />
              )}
            </>
          )}

          {/* ========================================================================= */}
          {/* RESULTS DISPLAY: CARDS GRID OR TABLE */}
          {/* ========================================================================= */}
          {!loading && !error && !quotaError && filteredItems.length > 0 && (
            <section
              aria-label={isEs ? "Listado de props evaluados" : "Evaluated props list"}
              className="space-y-4"
            >
              {viewMode === "cards" ? (
                /* Card Grid View (Responsive from 360px to 4K) */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {filteredItems.map((prop, idx) => (
                    <PropCard
                      key={`${prop.player_name}-${prop.stat_type}-${prop.line}-${idx}`}
                      prop={prop}
                    />
                  ))}
                </div>
              ) : (
                /* Accessible Table View (Wide Screens / Tabular Mode) */
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 shadow-soft overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <caption className="sr-only">
                        {isEs
                          ? "Tabla de recomendaciones de props de jugadores NBA"
                          : "NBA player props recommendation table"}
                      </caption>
                      <thead>
                        <tr className="bg-surface-2 border-b border-border-subtle text-[10px] font-extrabold uppercase tracking-wider text-text-muted">
                          <th scope="col" className="py-3 px-4">
                            {isEs ? "Jugador / Equipo" : "Player / Team"}
                          </th>
                          <th scope="col" className="py-3 px-3">
                            {isEs ? "Línea / Cuota" : "Line / Odds"}
                          </th>
                          <th scope="col" className="py-3 px-3 text-center">
                            {isEs ? "Modelo vs Casa" : "Model vs Book"}
                          </th>
                          <th scope="col" className="py-3 px-3 text-center">
                            {isEs ? "Ventaja del modelo (sin validar)" : "Model edge (unvalidated)"}
                          </th>
                          <th scope="col" className="py-3 px-3 text-center">
                            {isEs ? "EV del modelo (sin validar)" : "Model EV (unvalidated)"}
                          </th>
                          <th scope="col" className="py-3 px-3 text-center">
                            {isEs ? "Inclinación del modelo" : "Model lean"}
                          </th>
                          <th scope="col" className="py-3 px-3 text-right">
                            {isEs ? "Detalles" : "Details"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {filteredItems.map((prop, idx) => (
                          <PropTableRow
                            key={`table-${prop.player_name}-${prop.stat_type}-${prop.line}-${idx}`}
                            prop={prop}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

import { PageHeader } from "@/components/PageHeader";
export default function PropsPage() {
  return (
    <Suspense fallback={<PropsSkeleton />}>
      <PropsPageContent />
    </Suspense>
  );
}
