"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { RadarChart } from "@/components/RadarChart";
import { MoreyballWidget } from "@/components/MoreyballWidget";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamLogo } from "@/components/TeamLogo";
import { PercentilePizzaChart, type PizzaChartData } from "@/components/PercentilePizzaChart";
import { RealShotChart, type RealShotChartData } from "@/components/RealShotChart";
import {
  getPlayerAnalysis,
  getPlayerProfile,
  getPlayerAdvancedStats,
  getPlayerSimilarities,
  getPlayerShots,
  getPlayerMoreyball,
  getHistoricalMatches,
  type PlayerAnalysisResponse,
  type PlayerProfileResponse,
  type PlayerAdvancedStatsResponse,
  type MoreyballMetricsResponse,
  API_BASE,
} from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

import { PageHeader } from "@/components/PageHeader";

interface PlayerDoppelgangerMatch {
  player_name: string;
  headshot_url?: string;
  season_label?: string;
  age_in_season?: number;
  similarity_pct?: number | null;
  archetype_name?: string;
  archetype_name_es?: string;
  archetype_name_en?: string;
  shared_traits_es?: string[];
  shared_traits_en?: string[];
  key_comparison_stats?: Record<string, { target: number; comp: number }>;
}

interface PlayerDoppelgangerData {
  target_player_name: string;
  matches?: PlayerDoppelgangerMatch[];
}

export default function PlayerPage() {
  const params = useParams();
  const rawName = params.name as string;
  const decodedName = decodeURIComponent(rawName || "");

  const { t, formatHeight, formatWeight, language, seasonId, seasonLabel } = usePreferences();
  const [activeTab, setActiveTab] = useState<"overview" | "pizza" | "shotchart" | "doppelgangers">("overview");

  const [analysis, setAnalysis] = useState<PlayerAnalysisResponse | null>(null);
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [advanced, setAdvanced] = useState<PlayerAdvancedStatsResponse | null>(null);
  const [moreyball, setMoreyball] = useState<MoreyballMetricsResponse | null>(null);
  
  // Advanced Expansion Analytics Data
  const [pizzaData, setPizzaData] = useState<PizzaChartData | null>(null);
  const [realShotData, setRealShotData] = useState<RealShotChartData | null>(null);
  const [doppelData, setDoppelData] = useState<PlayerDoppelgangerData | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!decodedName || !seasonId) return;
    let cancelled = false;

    async function loadPlayer(name: string, activeSeasonId: number) {
      setLoading(true);
      const [analysisRes, profileRes, advancedRes, , , moreyRes, , pizzaRes, realShotRes, doppelRes] =
        await Promise.allSettled([
          getPlayerAnalysis(name, activeSeasonId),
          getPlayerProfile(name),
          getPlayerAdvancedStats(name, activeSeasonId),
          getPlayerSimilarities(name, activeSeasonId),
          getPlayerShots(name, activeSeasonId),
          getPlayerMoreyball(name, activeSeasonId),
          getHistoricalMatches(name, activeSeasonId),
          fetch(`${API_BASE}/player/${encodeURIComponent(name)}/pizza-chart?season_id=${activeSeasonId}`).then((r) => r.ok ? r.json() : null),
          fetch(`${API_BASE}/players/${encodeURIComponent(name)}/shot-chart?season_id=${activeSeasonId}&max_shots=350`).then((r) => r.ok ? r.json() : null),
          fetch(`${API_BASE}/doppelgangers?player_id_or_name=${encodeURIComponent(name)}&season_id=${activeSeasonId}&top_k=5`).then((r) => r.ok ? r.json() : null),
        ]);

      if (cancelled) return;

      if (analysisRes.status === "fulfilled") setAnalysis(analysisRes.value);
      else setAnalysis(null);

      if (profileRes.status === "fulfilled") setProfile(profileRes.value);

      if (advancedRes.status === "fulfilled") setAdvanced(advancedRes.value);
      else setAdvanced(null);

      if (moreyRes.status === "fulfilled") setMoreyball(moreyRes.value);
      else setMoreyball(null);

      if (pizzaRes.status === "fulfilled" && pizzaRes.value) setPizzaData(pizzaRes.value);
      else setPizzaData(null);
      if (realShotRes.status === "fulfilled" && realShotRes.value) setRealShotData(realShotRes.value);
      else setRealShotData(null);
      if (doppelRes.status === "fulfilled" && doppelRes.value) setDoppelData(doppelRes.value);
      else setDoppelData(null);

      setLoading(false);
    }

    loadPlayer(decodedName, seasonId);
    return () => {
      cancelled = true;
    };
  }, [decodedName, seasonId]);

  const pStats = analysis?.player_stats || {};
  const cStats = analysis?.cluster_mean || {};
  const roleBreakdown = analysis?.role_breakdown || [];
  const hasAnalysisStats = Object.keys(pStats).length > 0;
  const hasClusterStats = Object.keys(cStats).length > 0;
  const formatNumber = (value?: number | null) => value == null ? "—" : value.toFixed(1);
  const formatPercentage = (value?: number | null) => value == null ? "—" : `${(value * 100).toFixed(1)}%`;

  return (
    <div className="min-h-screen bg-surface-2 text-text-primary pb-20">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      <div className="">
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
          {/* Back Link */}
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-caption font-bold text-text-secondary hover:text-text-primary transition-colors uppercase tracking-wider"
          >
            <Icon name="arrowLeft" className="h-4 w-4" />
            {t("nav_scouting_hub")}
          </Link>

        {/* Player Header Card */}
        <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft relative overflow-hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="relative">
                <PlayerAvatar
                  headshotUrl={profile?.headshot_url}
                  playerName={decodedName}
                  size={64}
                  className="ring-4 ring-border-subtle shadow-soft"
                />

                {profile?.team_abbreviation && (
                  <div className="absolute -bottom-2 -right-2 rounded-full bg-surface-1 p-1 shadow-soft ring-1 ring-border-subtle">
                    <TeamLogo abbreviation={profile.team_abbreviation} size={28} />
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-caption font-bold text-text-primary">
                    {profile?.position || "—"}
                  </span>
                  <span className="text-caption font-medium text-text-secondary">
                    {profile?.team_name || "—"}
                  </span>
                </div>
                <PageHeader icon="player" title={decodedName} description={t("page_player_subtitle")} />
<div className="flex items-center gap-2 mt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-accent/10 border border-accent/30 px-2.5 py-1 text-caption font-bold text-accent">
                    <Icon name="sparkle" className="h-3.5 w-3.5" />
                    {analysis?.role_name || "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Bio Info */}
            <div className="flex flex-wrap items-center gap-4 text-caption font-medium text-text-secondary bg-surface-2 p-3.5 rounded-[var(--radius-card)] border border-border-subtle">
              <div>{t("height_label")}: <strong className="text-text-primary font-bold">{formatHeight(profile?.height, profile?.height_cm)}</strong></div>
              <div>{t("weight_label")}: <strong className="text-text-primary font-bold">{formatWeight(profile?.weight, profile?.weight_kg)}</strong></div>
              {profile?.age && <div>{t("age_label")}: <strong className="text-text-primary font-bold">{profile.age} {t("years_old")}</strong></div>}
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-6 mt-6 border-t border-border-subtle">
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center">
              <div className="text-caption uppercase font-bold text-text-muted">{t("pts_label")} ({t("ppg_label")})</div>
              <div className="font-mono text-title font-black text-text-primary">
                {formatNumber(pStats.pts)}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center">
              <div className="text-caption uppercase font-bold text-text-muted">{t("reb_label")} ({t("rpg_label")})</div>
              <div className="font-mono text-title font-black text-text-primary">
                {formatNumber(pStats.reb)}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center">
              <div className="text-caption uppercase font-bold text-text-muted">{t("ast_label")} ({t("apg_label")})</div>
              <div className="font-mono text-title font-black text-text-primary">
                {formatNumber(pStats.ast)}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center">
              <div className="text-caption uppercase font-bold text-text-muted">{t("fg_label")}</div>
              <div className="font-mono text-title font-black text-accent">
                {formatPercentage(pStats.fg_pct)}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center col-span-2 sm:col-span-1">
              <div className="text-caption uppercase font-bold text-text-muted">{t("mpg_label")}</div>
              <div className="font-mono text-title font-black text-info">
                {formatNumber(pStats.min)}
              </div>
            </div>
          </div>
        </div>

        {!loading && !hasAnalysisStats && (
          <div role="status" className="rounded-[var(--radius-card)] border border-warning/30 bg-warning/10 p-4 text-body font-medium text-warning">
            {language === "es"
              ? "Las estadísticas de este jugador no están disponibles para la temporada seleccionada."
              : "Player statistics are unavailable for the selected season."}
          </div>
        )}

        {/* Tactical Expansion Tabs Switcher */}
        <div
          className="flex items-center gap-2 border-b border-border-subtle pb-3 overflow-x-auto"
          role="group"
          aria-label={language === "es" ? "Secciones del jugador" : "Player sections"}
        >
          <button
            type="button"
            aria-pressed={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors shrink-0 ${
              activeTab === "overview"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-secondary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "overview" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="layers" className="h-4 w-4" aria-hidden="true" />
            {language === "es" ? "Arquetipo & Radares" : "Archetypes & Radars"}
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "pizza"}
            onClick={() => setActiveTab("pizza")}
            className={`flex items-center gap-2 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors shrink-0 ${
              activeTab === "pizza"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-secondary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "pizza" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="pie" className="h-4 w-4" aria-hidden="true" />
            {language === "es" ? "Pizza Percentiles (FBref)" : "FBref Pizza Chart"}
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "shotchart"}
            onClick={() => setActiveTab("shotchart")}
            className={`flex items-center gap-2 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors shrink-0 ${
              activeTab === "shotchart"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-secondary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "shotchart" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="precision" className="h-4 w-4" aria-hidden="true" />
            {language === "es" ? "Mapa de Tiros Real" : "NBA Shot Chart"}
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "doppelgangers"}
            onClick={() => setActiveTab("doppelgangers")}
            className={`flex items-center gap-2 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors shrink-0 ${
              activeTab === "doppelgangers"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-secondary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "doppelgangers" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="players" className="h-4 w-4" aria-hidden="true" />
            {language === "es" ? "Clones Históricos" : "Doppelgängers"}
          </button>
        </div>

        {/* TAB 1: OVERVIEW & RADARS */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Soft Clustering Role Breakdown Section */}
            {roleBreakdown.length > 0 && (
              <section className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-7 shadow-soft space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-3.5">
                  <div>
                    <h2 className="text-body font-extrabold tracking-tight text-text-primary flex items-center gap-2">
                      <Icon name="layers" className="h-4 w-4 text-accent" />
                      {t("soft_clustering_title")}
                    </h2>
                    <p className="text-caption font-medium text-text-secondary mt-0.5">
                      {t("soft_clustering_subtitle")}
                    </p>
                  </div>
                  <span className="self-start sm:self-auto rounded-full border border-accent/30 bg-accent/10 px-3 py-1 font-mono text-caption font-bold text-accent">
                    {roleBreakdown[0]?.percentage}% {language === "es" ? roleBreakdown[0]?.role_name_es : roleBreakdown[0]?.role_name_en}
                  </span>
                </div>

                {/* Stacked Multi-Color Progress Bar */}
                <div
                  className="h-4 w-full overflow-hidden rounded-full bg-surface-2 flex shadow-inner"
                  role="img"
                  aria-label={roleBreakdown
                    .map((item) => `${language === "es" ? item.role_name_es : item.role_name_en}: ${item.percentage}%`)
                    .join(", ")}
                >
                  {roleBreakdown.map((item, idx) => (
                    <div
                      key={idx}
                      className="h-full hover:opacity-90"
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: item.color,
                      }}
                      title={`${language === "es" ? item.role_name_es : item.role_name_en}: ${item.percentage}%`}
                    />
                  ))}
                </div>

                {/* 7 Roles Percentage Cards Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
                  {roleBreakdown.map((item, idx) => {
                    const isPrimary = idx === 0;
                    return (
                      <div
                        key={idx}
                        className={`rounded-[var(--radius-card)] border p-3 flex flex-col justify-between transition ${
                          isPrimary
                            ? "border-accent/30 bg-accent/10 ring-1 ring-accent/50"
                            : "border-border-subtle bg-surface-2"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            {isPrimary && (
                              <span className="rounded-[var(--radius-xs)] bg-accent/10 px-1 py-0.5 text-caption font-bold text-accent inline-flex items-center">
                                <Icon name="star" className="h-3 w-3" aria-hidden />
                              </span>
                            )}
                          </div>
                          <div className="text-caption font-bold text-text-primary mt-2 line-clamp-2 leading-tight">
                            {language === "es" ? item.role_name_es : item.role_name_en}
                          </div>
                        </div>

                        <div className="mt-3 font-mono text-body font-black text-text-primary">
                          {item.percentage}%
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Moreyball Optimization Widget */}
            {moreyball ? (
              <section className="space-y-4">
                <MoreyballWidget data={moreyball} />
              </section>
            ) : !loading && (
              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 text-center text-body text-text-secondary">
                {language === "es" ? "Métricas Moreyball no disponibles." : "Moreyball metrics are unavailable."}
              </div>
            )}

            {/* Dual Scouting Lab Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Radar Chart (7 cols) */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <h2 className="text-heading font-extrabold tracking-tight text-text-primary flex items-center gap-2">
                    <Icon name="goal" className="h-5 w-5 text-accent" />
                    {t("radar_title")}
                  </h2>
                  <p className="text-caption font-medium text-text-secondary mt-0.5">
                    {t("radar_subtitle", {
                      role: analysis?.role_name || "—",
                    })}
                  </p>
                </div>

                {hasAnalysisStats && hasClusterStats ? (
                  <RadarChart
                    playerStats={pStats}
                    clusterStats={cStats}
                    playerName={decodedName}
                    clusterName={analysis?.role_name || t("radar_benchmark")}
                  />
                ) : (
                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-8 text-center text-body text-text-secondary">
                    {language === "es" ? "Radar no disponible." : "Radar data is unavailable."}
                  </div>
                )}

                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 shadow-soft">
                  <div className="flex items-center gap-2 text-caption font-bold uppercase tracking-wider text-accent">
                    <Icon name="energy" className="h-4 w-4" />
                    {t("diagnostic_title")}
                  </div>
                  <p className="mt-2 text-caption text-text-primary leading-relaxed font-medium">
                    {hasAnalysisStats ? t("diagnostic_text", {
                      name: decodedName,
                      role: analysis?.role_name || "—",
                      pts: formatNumber(pStats.pts),
                      ast: formatNumber(pStats.ast),
                      season: seasonLabel,
                    }) : (
                      language === "es" ? "Diagnóstico no disponible." : "Diagnostic data is unavailable."
                    )}
                  </p>
                </div>
              </div>

              {/* Advanced Metrics (5 cols) */}
              <div className="lg:col-span-5 space-y-5">
                <div>
                  <h2 className="text-heading font-extrabold tracking-tight text-text-primary flex items-center gap-2">
                    <Icon name="barChart" className="h-5 w-5 text-info" />
                    {t("advanced_metrics_title")}
                  </h2>
                  <p className="text-caption font-medium text-text-secondary mt-0.5">
                    {t("advanced_metrics_subtitle")}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                    <div className="flex items-center justify-between text-caption">
                      <span className="font-bold text-text-primary">{t("metric_ts")}</span>
                      <span className="font-mono font-extrabold text-accent">
                        {formatPercentage(advanced?.ts_pct)}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full w-full origin-left rounded-full bg-accent"
                        style={{ transform: `scaleX(${advanced?.ts_pct == null ? 0 : Math.min(advanced.ts_pct * 130, 100) / 100})` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                    <div className="flex items-center justify-between text-caption">
                      <span className="font-bold text-text-primary">{t("metric_usg")}</span>
                      <span className="font-mono font-extrabold text-info">
                        {formatPercentage(advanced?.usg_pct)}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full w-full origin-left rounded-full bg-info"
                        style={{ transform: `scaleX(${advanced?.usg_pct == null ? 0 : Math.min(advanced.usg_pct * 260, 100) / 100})` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                    <div className="flex items-center justify-between text-caption">
                      <span className="font-bold text-text-primary">{t("metric_per")}</span>
                      <span className="font-mono font-extrabold text-success">
                        {formatNumber(advanced?.per)}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full w-full origin-left rounded-full bg-success"
                        style={{ transform: `scaleX(${advanced?.per == null ? 0 : Math.min((advanced.per / 32) * 100, 100) / 100})` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft">
                    <div className="flex items-center justify-between text-caption">
                      <span className="font-bold text-text-primary">{t("metric_bpm")}</span>
                      <span className="font-mono font-extrabold text-info">
                        {advanced?.bpm == null ? "—" : `${advanced.bpm > 0 ? "+" : ""}${advanced.bpm.toFixed(1)}`}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full w-full origin-left rounded-full bg-info"
                        style={{ transform: `scaleX(${advanced?.bpm == null ? 0 : Math.max(Math.min((advanced.bpm + 5) * 10, 100), 10) / 100})` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PIZZA PERCENTILE CHART */}
        {activeTab === "pizza" && (
          <div className="space-y-4">
            {pizzaData ? (
              <PercentilePizzaChart data={pizzaData} />
            ) : (
              <div className="bg-surface-1 p-8 rounded-[var(--radius-card)] border border-border-subtle text-center text-text-secondary">
                {loading
                  ? (language === "es" ? "Cargando datos del gráfico de pizza..." : "Loading pizza chart metrics...")
                  : (language === "es" ? "Métricas del gráfico de pizza no disponibles." : "Pizza chart metrics are unavailable.")}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REAL NBA SHOT CHART */}
        {activeTab === "shotchart" && (
          <div className="space-y-4">
            {realShotData ? (
              <RealShotChart data={realShotData} />
            ) : (
              <div className="bg-surface-1 p-8 rounded-[var(--radius-card)] border border-border-subtle text-center text-text-secondary">
                {loading
                  ? (language === "es" ? "Cargando mapa de tiros NBA..." : "Loading NBA spatial shot chart...")
                  : (language === "es" ? "Mapa de tiros no disponible." : "Shot chart data is unavailable.")}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: HISTORICAL DOPPELGANGERS */}
        {activeTab === "doppelgangers" && (
          <div className="space-y-4">
            {doppelData ? (
              <div className="bg-surface-1 rounded-[var(--radius-xl)] border border-border-subtle p-6 shadow-soft space-y-6">
                <div>
                  <h3 className="text-heading font-extrabold text-text-primary">
                    {language === "es" ? "Clones Históricos de" : "Historical Clones for"} {doppelData.target_player_name}
                  </h3>
                  <p className="text-caption text-text-secondary mt-1">
                    {language === "es"
                      ? "Calculado a través de similitud de coseno multidimensional en 40 años de estadísticas de la NBA."
                      : "Calculated via multi-dimensional cosine similarity across 40 years of NBA statistics."}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {doppelData.matches?.map((m: PlayerDoppelgangerMatch, idx: number) => {
                    const traits = language === "es" ? (m.shared_traits_es || []) : (m.shared_traits_en || []);
                    const archetype = language === "es" ? (m.archetype_name_es || m.archetype_name) : (m.archetype_name_en || m.archetype_name);

                    return (
                      <div
                        key={idx}
                        className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-5 flex flex-col justify-between hover:border-accent/30 transition"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-caption font-bold text-text-muted">#{idx + 1} Match</span>
                            <span className="px-2.5 py-0.5 rounded-full text-caption font-black font-mono bg-accent/10 text-accent">
                              {m.similarity_pct == null ? "—" : `${m.similarity_pct.toFixed(1)}%`} {language === "es" ? "Similitud" : "Similarity"}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 mt-3">
                            <PlayerAvatar
                              headshotUrl={m.headshot_url}
                              playerName={m.player_name}
                              size={40}
                              className="ring-1 ring-border-subtle"
                            />
                            <div>
                              <h4 className="text-body font-bold text-text-primary leading-tight">{m.player_name}</h4>
                              <div className="text-caption text-text-secondary font-medium">
                                {m.season_label} {m.age_in_season ? `• ${m.age_in_season} ${language === "es" ? "años" : "yrs"}` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3">
                            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-surface-1 text-caption font-bold text-accent border border-accent/30">
                              {archetype}
                            </span>
                          </div>

                          {traits.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1">
                              {traits.slice(0, 3).map((trait: string, tIdx: number) => (
                                <span key={tIdx} className="inline-flex items-center gap-1 text-caption bg-surface-1 text-text-primary px-2 py-0.5 rounded-[var(--radius-xs)] border border-border-subtle font-medium">
                                  <Icon name="check" className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {trait}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {m.key_comparison_stats && (
                          <div className="mt-4 pt-3 border-t border-border-subtle grid grid-cols-3 gap-1.5 text-center text-caption font-mono">
                            {Object.entries(m.key_comparison_stats).slice(0, 3).map(([k, vals], sIdx) => (
                              <div key={sIdx} className="bg-surface-1 p-1 rounded-[var(--radius-xs)] border border-border-subtle">
                                <div className="text-text-muted uppercase font-bold">{k}</div>
                                <div className="text-text-primary font-extrabold">{vals.comp} vs {vals.target}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-surface-1 p-8 rounded-[var(--radius-card)] border border-border-subtle text-center text-text-secondary">
                {loading
                  ? (language === "es" ? "Cargando doppelgängers históricos..." : "Loading historical clones...")
                  : (language === "es" ? "Clones históricos no disponibles." : "Historical clones are unavailable.")}
              </div>
            )}
          </div>
        )}
      </main>
      </div>
    </div>
  );
}

