"use client";

import React, { useEffect, useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { TrainingTriRadar } from "@/components/TrainingTriRadar";
import {
  getTrainingAnalysis,
  getSeasons,
  getPlayers,
  type TrainingAnalysisResponse,
  type SeasonItem,
  type PlayerListItem,
  type DrillRecommendation,
  type StatGapItem,
} from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

const PRESET_PLAYERS = [
  { name: "Stephen Curry", season: "2015-16", label: "Curry '16 (PG)", pos: "PG" },
  { name: "Nikola Jokic", season: "2023-24", label: "Jokic '24 (C)", pos: "C" },
  { name: "LeBron James", season: "2012-13", label: "LeBron '13 (SF)", pos: "SF" },
  { name: "Kawhi Leonard", season: "2018-19", label: "Kawhi '19 (SF)", pos: "SF" },
  { name: "Anthony Edwards", season: "2023-24", label: "Edwards '24 (SG)", pos: "SG" },
  { name: "Giannis Antetokounmpo", season: "2019-20", label: "Giannis '20 (PF)", pos: "PF" },
];

import { PageHeader } from "@/components/PageHeader";
export default function TrainingCampPage() {
  const { t, language } = usePreferences();

  // State
  const [selectedPlayer, setSelectedPlayer] = useState<string>("Stephen Curry");
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | undefined>(undefined);
  const [activeRegimeId, setActiveRegimeId] = useState<string>("balanced");
  const [trainingIntensity, setTrainingIntensity] = useState<string>("high");

  const [analysis, setAnalysis] = useState<TrainingAnalysisResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [seasons, setSeasons] = useState<SeasonItem[]>([]);
  const [allPlayers, setAllPlayers] = useState<PlayerListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [highlightedStat, setHighlightedStat] = useState<string | null>(null);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);

  // Click outside to close player search dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Load Seasons and Player Catalog
  useEffect(() => {
    async function initCatalog() {
      try {
        const [seasonData, playersData] = await Promise.all([
          getSeasons().catch(() => []),
          getPlayers().catch(() => []),
        ]);
        setSeasons(seasonData);
        setAllPlayers(playersData);
        if (seasonData.length > 0 && selectedSeasonId === undefined) {
          const activeS = seasonData.find((s) => s.is_active) || seasonData[0];
          setSelectedSeasonId(activeS.id);
        }
      } catch (err) {
        console.error("Failed to load catalog:", err);
      }
    }
    initCatalog();
  }, []);


  // Fetch Training Analysis
  useEffect(() => {
    let isCancelled = false;
    async function loadAnalysis() {
      setLoading(true);
      setError(null);
      try {
        const res = await getTrainingAnalysis(
          selectedPlayer,
          selectedSeasonId,
          trainingIntensity
        );
        if (!isCancelled) {
          setAnalysis(res);
        }
      } catch (err: any) {
        if (!isCancelled) {
          setError(err?.message || "No se pudo cargar el análisis de entrenamiento");
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    if (selectedPlayer) {
      loadAnalysis();
    }

    return () => {
      isCancelled = true;
    };
  }, [selectedPlayer, selectedSeasonId, trainingIntensity]);

  // Filtered Players for Autocomplete
  const filteredPlayers = useMemo(() => {
    if (!searchQuery.trim()) return allPlayers.slice(0, 10);
    const q = searchQuery.toLowerCase();
    return allPlayers
      .filter((p) => p.player_name.toLowerCase().includes(q))
      .slice(0, 12);
  }, [allPlayers, searchQuery]);

  // Active Regime Plan
  const currentRegime = useMemo(() => {
    if (!analysis || !analysis.training_regimes) return null;
    return (
      analysis.training_regimes.find((r) => r.regime_id === activeRegimeId) ||
      analysis.training_regimes[0]
    );
  }, [analysis, activeRegimeId]);

  // Grade color helper
  const getGradeBadge = (grade: string) => {
    if (grade.startsWith("A")) {
      return "border-success/30 bg-success/10 text-success ring-success/50";
    }
    if (grade.startsWith("B")) {
      return "border-info/30 bg-info/10 text-info ring-info/50";
    }
    if (grade.startsWith("C")) {
      return "border-warning/30 bg-warning/10 text-warning ring-warning/50";
    }
    return "border-danger/30 bg-danger/10 text-danger ring-danger/50";
  };

  const getStatusBadge = (status: StatGapItem["status"]) => {
    switch (status) {
      case "elite":
        return {
          label: language === "es" ? "Élite (+40%)" : "Elite (+40%)",
          classes: "border-accent/30 bg-accent/10 text-accent",
          icon: "sparkle" as const,
        };
      case "strength":
        return {
          label: language === "es" ? "Fortaleza" : "Strength",
          classes: "border-success/30 bg-success/10 text-success",
          icon: "trendUp" as const,
        };
      case "average":
        return {
          label: language === "es" ? "En la Media" : "Average",
          classes: "border-border-subtle bg-surface-2 text-text-secondary",
          icon: "neutral" as const,
        };
      case "weakness":
        return {
          label: language === "es" ? "Punto Débil" : "Weakness",
          classes: "border-warning/30 bg-warning/10 text-warning",
          icon: "trendDown" as const,
        };
      case "critical_deficit":
        return {
          label: language === "es" ? "Déficit Crítico" : "Critical Gap",
          classes: "border-danger/30 bg-danger/10 text-danger font-bold",
          icon: "statusWarn" as const,
        };
    }
  };

  return (
    <div className="min-h-screen bg-surface-2 text-text-primary">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        
        {/* Header Title Section */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border-subtle pb-6">
          <div>
            <PageHeader icon="training" title={t("page_training_title")} description={t("page_training_subtitle")} />
          </div>

          {/* Quick Stats Pill */}
          {analysis && (
            <div className="flex items-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-2 shadow-soft">
              <div className="rounded-[var(--radius-lg)] bg-info/10 px-3 py-1.5 text-center">
                <span className="block text-[10px] font-extrabold uppercase text-info">
                  {analysis.position_group} ({analysis.position})
                </span>
                <span className="text-caption font-black text-text-primary">
                  {analysis.total_position_peers} {language === "es" ? "Pares" : "Peers"}
                </span>
              </div>
              <div className="rounded-[var(--radius-lg)] bg-accent/10 px-3 py-1.5 text-center">
                <span className="block text-[10px] font-extrabold uppercase text-accent">
                  {t("training_fulfillment_score") || "Cumplimiento"}
                </span>
                <span className="text-caption font-black text-accent">
                  {analysis.role_fulfillment.overall_score}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Preset Selector Chips & Search Bar */}
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft space-y-3">
          {/* Preset Selector Chips, Intensity & Season */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-caption font-bold uppercase tracking-wider text-text-muted">
              {language === "es" ? "Exploración Rápida de Casos Tácticos:" : "Quick Tactical Presets:"}
            </span>

            <div className="flex items-center gap-3">
              {/* Intensity Switcher */}
              <div className="flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-0.5">
                {(["standard", "high", "elite"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setTrainingIntensity(lvl)}
                    className={`rounded-[var(--radius-md)] px-2.5 py-1 text-[11px] font-bold capitalize transition ${
                      trainingIntensity === lvl
                        ? "bg-surface-1 text-info shadow-soft font-extrabold"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {lvl === "standard"
                      ? language === "es"
                        ? "Estándar"
                        : "Standard"
                      : lvl === "high"
                      ? "Pro"
                      : "Élite NBA"}
                  </button>
                ))}
              </div>

              {/* Season Selector Dropdown */}
              {seasons.length > 0 && (
                <div className="flex items-center gap-2">
                  <label className="text-caption font-semibold text-text-secondary">
                    {t("training_select_season") || "Temporada"}:
                  </label>
                  <select
                    value={selectedSeasonId || ""}
                    onChange={(e) => setSelectedSeasonId(Number(e.target.value))}
                    className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1.5 text-caption font-bold text-text-primary focus:border-info/30 focus:outline-hidden"
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.season_label} {s.is_active ? "🔥" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_PLAYERS.map((preset) => {
              const isSelected = selectedPlayer === preset.name;
              return (
                <button
                  key={preset.name}
                  onClick={() => {
                    setSelectedPlayer(preset.name);
                    const matchSeason = seasons.find(
                      (s) =>
                        s.season_label.includes(preset.season) ||
                        s.season_label.replace(/\s+/g, "").includes(preset.season.replace(/\s+/g, ""))
                    );
                    if (matchSeason) setSelectedSeasonId(matchSeason.id);
                  }}
                  className={`rounded-[var(--radius-lg)] border px-3 py-1.5 text-caption font-bold transition-all ${
                    isSelected
                      ? "border-info/30 bg-info/10 text-info shadow-soft"
                      : "border-border-subtle bg-surface-2 text-text-secondary hover:border-border-subtle hover:bg-surface-2"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Search Player Dropdown */}
          <div className="relative pt-2" ref={searchContainerRef}>

            <div className="flex items-center gap-2 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2">
              <Icon name="search" className="h-4 w-4 text-text-muted" />
              <input
                type="text"
                placeholder={t("nav_search_placeholder") || "Buscar otro jugador de la NBA..."}
                value={searchQuery}
                onFocus={() => setIsSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                className="w-full bg-transparent text-caption font-medium text-text-primary placeholder-text-muted focus:outline-hidden"
              />
              {selectedPlayer && (
                <span className="text-[11px] font-bold text-info bg-info/10 px-2 py-0.5 rounded-[var(--radius-sm)] truncate max-w-[140px]">
                  {selectedPlayer}
                </span>
              )}
            </div>

            {/* Dropdown list */}
            {isSearchOpen && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 p-1 shadow-raised">
                {filteredPlayers.length === 0 ? (
                  <div className="p-3 text-center text-caption text-text-muted">
                    {language === "es" ? "No se encontraron jugadores" : "No players found"}
                  </div>
                ) : (
                  filteredPlayers.map((p) => (
                    <button
                      key={p.player_id}
                      onClick={() => {
                        setSelectedPlayer(p.player_name);
                        setIsSearchOpen(false);
                        setSearchQuery("");
                      }}
                      className="flex w-full items-center justify-between rounded-[var(--radius-md)] px-3 py-2 text-left text-caption font-semibold text-text-primary hover:bg-info/10 hover:text-info transition"
                    >
                      <span>{p.player_name}</span>
                      <span className="text-[10px] font-mono font-bold text-text-muted">
                        {p.team_abbreviation || "NBA"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Loading / Error States */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-16 text-center shadow-soft">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-info/30 border-t-transparent" />
            <p className="mt-4 text-body font-bold text-text-primary">
              {language === "es"
                ? "Extrayendo cohorte posicional y calculando plan de entrenamiento..."
                : "Extracting positional cohort and calculating training prescription..."}
            </p>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-[var(--radius-xl)] border border-danger/30 bg-danger/10 p-8 text-center text-danger">
            <Icon name="statusError" className="mx-auto h-8 w-8 text-danger mb-2" />
            <h3 className="text-body font-bold">Error en el análisis de entrenamiento</h3>
            <p className="text-caption mt-1">{error}</p>
          </div>
        )}

        {/* Main Analysis Content */}
        {analysis && !loading && (
          <div className="space-y-8">
            
            {/* HERO CARD: Player Profile & Role Fulfillment Assessment */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Left Column: Player Identity & Tactical Archetype */}
              <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between space-y-6">
                <div className="flex items-start gap-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-2 shadow-inner">
                    <Image
                      src={analysis.headshot_url}
                      alt={analysis.player_name}
                      fill
                      className="object-cover object-top"
                      unoptimized
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-[var(--radius-sm)] border border-info/30 bg-info/10 px-2 py-0.5 text-[10px] font-black text-info">
                        {analysis.position} • {analysis.position_group}
                      </span>
                      <span className="text-caption font-mono font-bold text-text-muted">
                        {analysis.season_label}
                      </span>
                    </div>
                    <h2 className="text-heading font-black text-text-primary tracking-tight leading-tight">
                      {analysis.player_name}
                    </h2>
                    <p className="text-caption font-semibold text-text-secondary">
                      {analysis.team_name} ({analysis.team_abbreviation})
                    </p>
                  </div>
                </div>

                {/* Archetype Pill */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-2">
                  <div className="flex items-center justify-between text-caption font-bold text-text-secondary">
                    <span>{language === "es" ? "Arquetipo Táctico:" : "Tactical Archetype:"}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: analysis.archetype_color }}
                    />
                  </div>
                  <div
                    className="rounded-[var(--radius-lg)] px-3 py-1.5 text-caption font-extrabold text-text-primary text-center shadow-soft"
                    style={{ backgroundColor: analysis.archetype_color }}
                  >
                    {language === "es" ? analysis.archetype_name_es : analysis.archetype_name_en}
                  </div>
                </div>

                {/* Per-Game Stats Strip */}
                <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-border-subtle">
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-[10px] font-bold text-text-muted uppercase">PTS</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.pts}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-[10px] font-bold text-text-muted uppercase">REB</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.reb}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-[10px] font-bold text-text-muted uppercase">AST</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.ast}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-[10px] font-bold text-text-muted uppercase">3P%</span>
                    <span className="text-body font-black text-text-primary">
                      {Math.round((analysis.current_stats.fg3_pct || 0) * 100)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Center & Right Column: Role Fulfillment Assessment */}
              <div className="lg:col-span-2 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between space-y-6">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon name="achievement" className="h-5 w-5 text-info" />
                      <h3 className="text-body font-extrabold text-text-primary">
                        {t("training_role_assessment") || "Diagnóstico de Cumplimiento de Rol"}
                      </h3>
                    </div>
                    <span className="text-caption font-semibold text-text-muted">
                      {analysis.total_position_peers} {language === "es" ? "jugadores en la cohorte" : "peers in cohort"}
                    </span>
                  </div>

                  {/* Big Grade Banner */}
                  <div className="mt-4 flex flex-col sm:flex-row items-center gap-6 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-[var(--radius-card)] border-2 text-title font-black shadow-soft ring-4 ${getGradeBadge(
                          analysis.role_fulfillment.letter_grade
                        )}`}
                      >
                        {analysis.role_fulfillment.letter_grade}
                      </div>
                      <div>
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-text-muted">
                          {t("training_role_grade") || "Calificación Posicional"}
                        </span>
                        <h4 className="text-body font-black text-text-primary">
                          {language === "es"
                            ? analysis.role_fulfillment.grade_label_es
                            : analysis.role_fulfillment.grade_label_en}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="h-2 w-28 rounded-full bg-surface-3 overflow-hidden">
                            <div
                              className="h-full bg-info rounded-full"
                              style={{ width: `${analysis.role_fulfillment.overall_score}%` }}
                            />
                          </div>
                          <span className="text-caption font-black text-info">
                            {analysis.role_fulfillment.overall_score}/100
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sm:border-l sm:border-border-subtle sm:pl-6 text-caption text-text-secondary font-medium leading-relaxed">
                      {language === "es"
                        ? analysis.role_fulfillment.verdict_es
                        : analysis.role_fulfillment.verdict_en}
                    </div>
                  </div>
                </div>

                {/* Strengths & Deficits Pill List */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-caption font-bold text-success">
                      <Icon name="statusOk" className="h-4 w-4" />
                      <span>{language === "es" ? "Fortalezas en su Posición" : "Positional Strengths"}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {(language === "es"
                        ? analysis.role_fulfillment.key_strengths_es
                        : analysis.role_fulfillment.key_strengths_en
                      ).map((str, idx) => (
                        <li
                          key={idx}
                          className="flex items-center gap-2 rounded-[var(--radius-lg)] bg-success/10 border border-success/30 px-3 py-1.5 text-caption font-medium text-success"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-success" />
                          <span className="truncate">{str}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-caption font-bold text-warning">
                      <Icon name="statusWarn" className="h-4 w-4" />
                      <span>{language === "es" ? "Áreas Críticas por Desarrollar" : "Primary Deficits to Address"}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {(language === "es"
                        ? analysis.role_fulfillment.primary_deficits_es
                        : analysis.role_fulfillment.primary_deficits_en
                      ).map((def, idx) => (
                        <li
                          key={idx}
                          className="flex items-center gap-2 rounded-[var(--radius-lg)] bg-warning/10 border border-warning/30 px-3 py-1.5 text-caption font-medium text-warning"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                          <span className="truncate">{def}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

              </div>

            </div>

            {/* RADAR TRI-DIMENSIONAL & POSITIONAL COHORT BENCHMARK */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Radar Chart Component */}
              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon name="layers" className="h-5 w-5 text-info" />
                      <h3 className="text-body font-extrabold text-text-primary">
                        {t("training_radar_title") || "Radar Tri-Dimensional de Rendimiento"}
                      </h3>
                    </div>
                    <span className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-text-secondary">
                      3 Layers
                    </span>
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {t("training_radar_sub") ||
                      "Actual vs Benchmark Posicional vs Proyección Post-Entrenamiento"}
                  </p>
                </div>

                <div className="py-4">
                  <TrainingTriRadar
                    labels={analysis.radar_labels}
                    playerValues={analysis.radar_player_values}
                    benchmarkValues={analysis.radar_benchmark_values}
                    projectedValues={analysis.radar_projected_values}
                    playerName={analysis.player_name}
                    positionLabel={analysis.position}
                  />
                </div>

                {/* Radar Legend Helper */}
                <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center text-[11px] font-bold">
                  <div className="flex items-center justify-center gap-1.5 text-accent">
                    <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                    <span>{analysis.player_name}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-surface-3" />
                    <span>Media {analysis.position}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-info">
                    <span className="h-2.5 w-2.5 rounded-full bg-info" />
                    <span>Proyección ⚡</span>
                  </div>
                </div>
              </div>

              {/* Positional Stat Gaps Matrix */}
              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon name="barChart" className="h-5 w-5 text-info" />
                      <h3 className="text-body font-extrabold text-text-primary">
                        {t("training_gaps_title") || "Matriz de Brechas Estadísticas"}
                      </h3>
                    </div>
                    <span className="text-caption font-semibold text-text-muted">
                      vs {analysis.position_group} ({analysis.season_label})
                    </span>
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {language === "es"
                      ? "Diferencias relativas respecto a la media de otros jugadores en la misma posición."
                      : "Relative deltas against the average of positional peers in the active season."}
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-caption">
                    <thead>
                      <tr className="border-b border-border-subtle text-[10px] font-extrabold uppercase text-text-muted tracking-wider">
                        <th className="pb-2">{t("training_stat_name") || "Métrica"}</th>
                        <th className="pb-2 text-right">{analysis.player_name.split(" ").pop()}</th>
                        <th className="pb-2 text-right">Media {analysis.position}</th>
                        <th className="pb-2 text-right">{t("training_diff") || "Delta"}</th>
                        <th className="pb-2 text-right">{t("training_status") || "Estado"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle font-medium">
                      {analysis.stat_gaps.map((gap) => {
                        const statusBadge = getStatusBadge(gap.status);
                                                const isGapSelected = highlightedStat === gap.stat_key;
                        return (
                          <tr
                            key={gap.stat_key}
                            onClick={() => setHighlightedStat(isGapSelected ? null : gap.stat_key)}
                            className={`cursor-pointer transition ${
                              isGapSelected
                                ? "bg-info/10 font-bold ring-1 ring-inset ring-info/50"
                                : "hover:bg-surface-2"
                            }`}
                          >
                            <td className="py-2.5 font-bold text-text-primary flex items-center gap-1.5">
                              {isGapSelected && <span className="h-1.5 w-1.5 rounded-full bg-info animate-pulse" />}
                              <span>{language === "es" ? gap.label_es : gap.label_en}</span>
                            </td>
                            <td className="py-2.5 text-right font-mono font-bold text-text-primary">
                              {gap.stat_key.includes("_pct")
                                ? `${Math.round(gap.player_value * 1000) / 10}%`
                                : gap.player_value}
                            </td>
                            <td className="py-2.5 text-right font-mono text-text-secondary">
                              {gap.stat_key.includes("_pct")
                                ? `${Math.round(gap.position_avg * 1000) / 10}%`
                                : gap.position_avg}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono font-extrabold ${
                                gap.diff > 0
                                  ? gap.stat_key === "tov" || gap.stat_key === "pf"
                                    ? "text-danger"
                                    : "text-success"
                                  : gap.stat_key === "tov" || gap.stat_key === "pf"
                                  ? "text-success"
                                  : "text-danger"
                              }`}
                            >
                              {gap.diff > 0 ? `+${gap.diff}` : gap.diff}
                              {gap.stat_key.includes("_pct") ? "" : ""}
                            </td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[10px] font-bold ${statusBadge.classes}`}
                              >
                                <Icon name={statusBadge.icon} className="h-3 w-3" />
                                <span>{statusBadge.label}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

              </div>

            </div>

            {/* PERSONALIZED TRAINING PRESCRIPTION & DRILLS */}
            <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-6">
              
              {/* Title & Regime Selector Tabs */}
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border-subtle pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Icon name="goal" className="h-5 w-5 text-info" />
                    <h3 className="text-heading font-black text-text-primary">
                      {t("training_plans_title") || "Prescripción de Entrenamiento Personalizado"}
                    </h3>
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {t("training_plans_sub") ||
                      "Drills de élite seleccionados para compensar debilidades y potenciar virtudes en su posición."}
                  </p>
                </div>

                {/* Regime Tabs */}
                <div className="flex flex-wrap gap-2">
                  {analysis.training_regimes.map((regime) => {
                    const isSelected = activeRegimeId === regime.regime_id;
                    return (
                      <button
                        key={regime.regime_id}
                        onClick={() => setActiveRegimeId(regime.regime_id)}
                        className={`flex items-center gap-1.5 rounded-[var(--radius-lg)] border px-3 py-1.5 text-caption font-bold transition-all ${
                          isSelected
                            ? "border-info/30 bg-info text-text-inverse shadow-soft "
                            : "border-border-subtle bg-surface-2 text-text-secondary hover:border-border-subtle hover:bg-surface-2"
                        }`}
                      >
                        {regime.regime_id === "balanced" && <Icon name="sparkle" className="h-3.5 w-3.5" />}
                        {regime.regime_id === "shooting_focus" && <Icon name="hot" className="h-3.5 w-3.5" />}
                        {regime.regime_id === "defensive_lockdown" && <Icon name="defense" className="h-3.5 w-3.5" />}
                        {regime.regime_id === "playmaking_mastery" && <Icon name="energy" className="h-3.5 w-3.5" />}
                        <span>{language === "es" ? regime.title_es : regime.title_en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Regime Details Header Strip */}
              {currentRegime && (
                <div className="rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-info">
                      {language === "es" ? currentRegime.title_es : currentRegime.title_en}
                    </span>
                    <p className="text-caption text-text-primary font-medium">
                      {language === "es" ? currentRegime.description_es : currentRegime.description_en}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="rounded-[var(--radius-lg)] border border-info/30 bg-surface-1 px-3 py-1.5 text-center">
                      <span className="block text-[9px] font-extrabold uppercase text-text-muted">
                        {language === "es" ? "Frecuencia" : "Frequency"}
                      </span>
                      <span className="text-caption font-black text-info">
                        {currentRegime.weekly_frequency}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Drills Grid */}
              {currentRegime && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {currentRegime.drills.map((drill, idx) => {
                    const isDrillHighlighted =
                      highlightedStat &&
                      (drill.stat_target.toLowerCase().includes(highlightedStat.toLowerCase()) ||
                        highlightedStat.toLowerCase().includes(drill.stat_target.toLowerCase()));
                    return (
                      <div
                        key={drill.id}
                        className={`rounded-[var(--radius-card)] border bg-surface-1 p-5 shadow-soft flex flex-col justify-between space-y-4 transition ${
                          isDrillHighlighted
                            ? "border-info/30 ring-2 ring-info/50 bg-info/10 shadow-soft"
                            : "border-border-subtle hover:border-info/30"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface-2 px-2 py-0.5 text-[10px] font-black uppercase text-text-secondary">
                              Drill #{idx + 1} • {drill.category}
                            </span>
                            <span
                              className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                drill.intensity === "elite"
                                  ? "bg-accent/10 text-accent"
                                  : drill.intensity === "high"
                                  ? "bg-accent/10 text-accent"
                                  : "bg-info/10 text-info"
                              }`}
                            >
                              {drill.intensity}
                            </span>
                          </div>

                          <h4 className="text-body font-extrabold text-text-primary">
                            {language === "es" ? drill.name_es : drill.name_en}
                          </h4>

                          <p className="text-caption text-text-secondary font-medium leading-relaxed">
                            {language === "es" ? drill.description_es : drill.description_en}
                          </p>
                        </div>

                        <div className="space-y-2 pt-3 border-t border-border-subtle">
                          <div className="flex items-center gap-1.5 text-caption text-text-primary font-semibold">
                            <Icon name="clock" className="h-3.5 w-3.5 text-text-muted shrink-0" />
                            <span className="truncate">{drill.sets_and_reps}</span>
                          </div>
                          <div className="flex items-center gap-1.5 rounded-[var(--radius-lg)] bg-success/10 border border-success/30 px-3 py-1.5 text-caption font-bold text-success">
                            <Icon name="energy" className="h-3.5 w-3.5 text-success shrink-0" />
                            <span className="truncate">
                              {language === "es" ? drill.projected_impact_es : drill.projected_impact_en}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>


            {/* SIMULATED IMPACT: BEFORE vs AFTER */}
            <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-gradient-to-br from-slate-900 to-slate-800 text-text-primary p-6 shadow-soft space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-info text-text-inverse font-black">
                    ⚡
                  </div>
                  <div>
                    <h3 className="text-body sm:text-heading font-black tracking-tight text-text-primary">
                      {t("training_simulation_title") || "Simulación de Impacto Post-Entrenamiento"}
                    </h3>
                    <p className="text-caption text-text-muted">
                      {language === "es"
                        ? "Proyección basada en la compleción del régimen de entrenamiento prescrito."
                        : "Projection modeled upon successful completion of the prescribed training program."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-[var(--radius-lg)] border border-border-strong bg-surface-3 px-3 py-1.5 text-center">
                    <span className="block text-[9px] font-bold text-text-muted uppercase">
                      {t("training_before") || "Antes"}
                    </span>
                    <span className="text-caption font-black text-danger">
                      {analysis.role_fulfillment.overall_score}% ({analysis.role_fulfillment.letter_grade})
                    </span>
                  </div>
                  <span className="text-info font-black">➔</span>
                  <div className="rounded-[var(--radius-lg)] border border-info/30 bg-info px-3 py-1.5 text-center">
                    <span className="block text-[9px] font-bold text-info uppercase">
                      {t("training_after") || "Después"}
                    </span>
                    <span className="text-caption font-black text-info">
                      {analysis.role_fulfillment.projected_score}% ({analysis.role_fulfillment.projected_grade})
                    </span>
                  </div>
                </div>
              </div>

              {/* Stat Deltas Comparison Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-3 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-text-muted">Puntos (PTS)</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">{analysis.current_stats.pts}</span>
                    <span className="text-body font-black text-info">
                      {analysis.projected_stats.pts} PPG
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-3 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-text-muted">Triples (3P%)</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">
                      {Math.round((analysis.current_stats.fg3_pct || 0) * 1000) / 10}%
                    </span>
                    <span className="text-body font-black text-info">
                      {Math.round((analysis.projected_stats.fg3_pct || 0) * 1000) / 10}%
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-3 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-text-muted">Pérdidas (TOV)</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">{analysis.current_stats.tov}</span>
                    <span className="text-body font-black text-success">
                      {analysis.projected_stats.tov} TOV
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-3 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-text-muted">Tiro de Campo (FG%)</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">
                      {Math.round((analysis.current_stats.fg_pct || 0) * 1000) / 10}%
                    </span>
                    <span className="text-body font-black text-info">
                      {Math.round((analysis.projected_stats.fg_pct || 0) * 1000) / 10}%
                    </span>
                  </div>
                </div>
              </div>

            </div>

          </div>
        )}

      </main>
    </div>
  );
}
