"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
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
  type StatGapItem,
} from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { contrastTextClassForBg } from "@/lib/utils";
import { PageHeader } from "@/components/PageHeader";

const PRESET_PLAYERS = [
  { name: "Stephen Curry", season: "2015-16", label: "Curry '16 (PG)", pos: "PG" },
  { name: "Nikola Jokic", season: "2023-24", label: "Jokic '24 (C)", pos: "C" },
  { name: "LeBron James", season: "2012-13", label: "LeBron '13 (SF)", pos: "SF" },
  { name: "Kawhi Leonard", season: "2018-19", label: "Kawhi '19 (SF)", pos: "SF" },
  { name: "Anthony Edwards", season: "2023-24", label: "Edwards '24 (SG)", pos: "SG" },
  { name: "Giannis Antetokounmpo", season: "2019-20", label: "Giannis '20 (PF)", pos: "PF" },
];

export default function TrainingCampPage() {
  const { t, language } = usePreferences();
  const seasonSelectId = useId();
  const searchInputId = useId();
  const searchListboxId = useId();
  const regimeTabsId = useId();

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
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Click outside or Escape to close player search dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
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
      } catch (err: unknown) {
        if (!isCancelled) {
          setError(err instanceof Error && err.message ? err.message : t("training_error_title"));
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
  }, [selectedPlayer, selectedSeasonId, trainingIntensity, t]);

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
                <span className="block text-caption font-extrabold uppercase text-info">
                  {analysis.position_group} ({analysis.position})
                </span>
                <span className="text-caption font-black text-text-primary">
                  {analysis.total_position_peers} {language === "es" ? "Pares" : "Peers"}
                </span>
              </div>
              <div className="rounded-[var(--radius-lg)] bg-accent/10 px-3 py-1.5 text-center">
                <span className="block text-caption font-extrabold uppercase text-accent">
                  {t("training_fulfillment_score")}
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

            <div className="flex flex-wrap items-center gap-3">
              {/* Intensity Switcher */}
              <div
                role="group"
                aria-label={t("training_intensity_aria")}
                className="flex items-center gap-1 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-1"
              >
                {(["standard", "high", "elite"] as const).map((lvl) => {
                  const isActive = trainingIntensity === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setTrainingIntensity(lvl)}
                      className={`inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-md)] px-3 py-1.5 text-caption font-bold capitalize transition cursor-pointer ${
                        isActive
                          ? "bg-accent text-text-inverse shadow-soft font-extrabold"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {isActive && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                      <span>
                        {lvl === "standard"
                          ? language === "es"
                            ? "Estándar"
                            : "Standard"
                          : lvl === "high"
                          ? "Pro"
                          : "Élite NBA"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Season Selector Dropdown */}
              {seasons.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor={seasonSelectId}
                    className="text-caption font-semibold text-text-secondary"
                  >
                    {t("training_select_season")}:
                  </label>
                  <select
                    id={seasonSelectId}
                    value={selectedSeasonId || ""}
                    onChange={(e) => setSelectedSeasonId(Number(e.target.value))}
                    className="min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-bold text-text-primary focus:border-info/50"
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.season_label}
                        {s.is_active ? ` ${t("training_active_tag")}` : ""}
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
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedPlayer(preset.name);
                    const matchSeason = seasons.find(
                      (s) =>
                        s.season_label.includes(preset.season) ||
                        s.season_label.replace(/\s+/g, "").includes(preset.season.replace(/\s+/g, ""))
                    );
                    if (matchSeason) setSelectedSeasonId(matchSeason.id);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-lg)] border px-3.5 py-2 text-caption font-bold transition-all cursor-pointer ${
                    isSelected
                      ? "border-accent bg-accent text-text-inverse shadow-soft"
                      : "border-border-subtle bg-surface-2 text-text-secondary hover:border-border-strong hover:text-text-primary"
                  }`}
                >
                  {isSelected && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Player Dropdown */}
          <div className="relative pt-2" ref={searchContainerRef}>
            <form
              role="search"
              onSubmit={(e) => e.preventDefault()}
              className="flex items-center gap-2 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1 focus-within:border-[var(--focus-ring)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)]"
            >
              <label htmlFor={searchInputId} className="sr-only">
                {t("training_search_aria")}
              </label>
              <Icon name="search" className="h-4 w-4 text-text-muted shrink-0" />
              <input
                id={searchInputId}
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-label={t("training_search_aria")}
                aria-expanded={isSearchOpen}
                aria-controls={searchListboxId}
                placeholder={t("nav_search_placeholder")}
                value={searchQuery}
                onFocus={() => setIsSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                className="w-full min-h-11 bg-transparent text-base sm:text-caption font-medium text-text-primary placeholder:text-text-muted rounded-[var(--radius-sm)]"
              />
              {selectedPlayer && (
                <span className="text-caption font-bold text-info bg-info/10 px-2.5 py-0.5 rounded-[var(--radius-sm)] truncate max-w-[160px] shrink-0">
                  {selectedPlayer}
                </span>
              )}
            </form>

            {/* Dropdown list */}
            {isSearchOpen && (
              <ul
                id={searchListboxId}
                role="listbox"
                tabIndex={0}
                aria-label={t("training_search_aria")}
                className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 p-1 shadow-raised"
              >
                {filteredPlayers.length === 0 ? (
                  <li className="p-3 text-center text-caption text-text-muted">
                    {language === "es" ? "No se encontraron jugadores" : "No players found"}
                  </li>
                ) : (
                  filteredPlayers.map((p) => (
                    <li key={p.player_id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={p.player_name === selectedPlayer}
                        onClick={() => {
                          setSelectedPlayer(p.player_name);
                          setIsSearchOpen(false);
                          setSearchQuery("");
                        }}
                        className="flex w-full min-h-11 items-center justify-between rounded-[var(--radius-md)] px-3 py-2 text-left text-caption font-semibold text-text-primary hover:bg-info/10 hover:text-info transition cursor-pointer"
                      >
                        <span>{p.player_name}</span>
                        <span className="text-caption font-mono font-bold text-text-muted">
                          {p.team_abbreviation || "NBA"}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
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
          <div
            role="alert"
            className="rounded-[var(--radius-xl)] border border-danger/30 bg-danger/10 p-8 text-center text-danger"
          >
            <Icon name="statusError" className="mx-auto h-8 w-8 text-danger mb-2" />
            <h2 className="text-body font-bold">{t("training_error_title")}</h2>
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
                      <span className="rounded-[var(--radius-sm)] border border-info/30 bg-info/10 px-2 py-0.5 text-caption font-black text-info">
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
                    className={`rounded-[var(--radius-lg)] px-3 py-1.5 text-caption font-extrabold text-center shadow-soft ${contrastTextClassForBg(analysis.archetype_color)}`}
                    style={{ backgroundColor: analysis.archetype_color }}
                  >
                    {language === "es" ? analysis.archetype_name_es : analysis.archetype_name_en}
                  </div>
                </div>

                {/* Per-Game Stats Strip */}
                <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-border-subtle">
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-caption font-bold text-text-muted uppercase">PTS</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.pts}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-caption font-bold text-text-muted uppercase">REB</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.reb}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-caption font-bold text-text-muted uppercase">AST</span>
                    <span className="text-body font-black text-text-primary">{analysis.current_stats.ast}</span>
                  </div>
                  <div className="rounded-[var(--radius-lg)] bg-surface-2 p-2">
                    <span className="block text-caption font-bold text-text-muted uppercase">3P%</span>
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
                        {t("training_role_assessment")}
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
                        <span className="block text-caption font-extrabold uppercase tracking-wider text-text-muted">
                          {t("training_role_grade")}
                        </span>
                        <h4 className="text-body font-black text-text-primary">
                          {language === "es"
                            ? analysis.role_fulfillment.grade_label_es
                            : analysis.role_fulfillment.grade_label_en}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="h-2 w-28 rounded-full bg-surface-3 overflow-hidden">
                            <div
                              className="h-full w-full origin-left bg-info rounded-full transition-transform duration-500"
                              style={{
                                transform: `scaleX(${Math.min(100, Math.max(0, analysis.role_fulfillment.overall_score)) / 100})`,
                              }}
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
                    <span className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface-2 px-2 py-0.5 text-caption font-bold text-text-secondary">
                      {t("training_layers_badge")}
                    </span>
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {t("training_radar_sub")}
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
                <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-center text-caption font-bold">
                  <div className="flex items-center justify-center gap-1.5 text-accent">
                    <span className="h-2.5 w-2.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                    <span className="truncate">{analysis.player_name}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-text-muted shrink-0" aria-hidden="true" />
                    <span>{t("training_avg_prefix", { pos: analysis.position })}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-info">
                    <Icon name="energy" className="h-3.5 w-3.5 shrink-0" />
                    <span>{t("training_projection_label")}</span>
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
                        {t("training_gaps_title")}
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
                      <tr className="border-b border-border-subtle text-caption font-extrabold uppercase text-text-muted tracking-wider">
                        <th className="pb-2">{t("training_stat_name")}</th>
                        <th className="pb-2 text-right">{analysis.player_name.split(" ").pop()}</th>
                        <th className="pb-2 text-right">{t("training_avg_prefix", { pos: analysis.position })}</th>
                        <th className="pb-2 text-right">{t("training_diff")}</th>
                        <th className="pb-2 text-right">{t("training_status")}</th>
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
                            <td className="py-1.5">
                              <button
                                type="button"
                                aria-pressed={isGapSelected}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHighlightedStat(isGapSelected ? null : gap.stat_key);
                                }}
                                className="flex min-h-11 items-center gap-1.5 font-bold text-text-primary text-left rounded-[var(--radius-sm)] cursor-pointer"
                              >
                                {isGapSelected && <Icon name="check" className="h-3.5 w-3.5 text-info shrink-0" />}
                                <span>{language === "es" ? gap.label_es : gap.label_en}</span>
                              </button>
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
                            </td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-caption font-bold ${statusBadge.classes}`}
                              >
                                <Icon name={statusBadge.icon} className="h-3.5 w-3.5" />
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
                      {t("training_plans_title")}
                    </h3>
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {t("training_plans_sub")}
                  </p>
                </div>

                {/* Regime Tabs */}
                <div
                  role="tablist"
                  aria-label={t("training_plans_title")}
                  className="flex flex-wrap gap-2"
                >
                  {analysis.training_regimes.map((regime) => {
                    const isSelected = activeRegimeId === regime.regime_id;
                    return (
                      <button
                        key={regime.regime_id}
                        type="button"
                        role="tab"
                        id={`${regimeTabsId}-tab-${regime.regime_id}`}
                        aria-selected={isSelected}
                        aria-controls={`${regimeTabsId}-panel`}
                        onClick={() => setActiveRegimeId(regime.regime_id)}
                        className={`flex min-h-11 items-center gap-1.5 rounded-[var(--radius-lg)] border px-3.5 py-2 text-caption font-bold transition-all cursor-pointer ${
                          isSelected
                            ? "border-accent bg-accent text-text-inverse shadow-soft"
                            : "border-border-subtle bg-surface-2 text-text-secondary hover:border-border-strong hover:text-text-primary"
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

              {/* Regime Details & Drills Tab Panel */}
              {currentRegime && (
                <div
                  role="tabpanel"
                  id={`${regimeTabsId}-panel`}
                  aria-labelledby={`${regimeTabsId}-tab-${currentRegime.regime_id}`}
                  className="space-y-6"
                >
                  {/* Regime Details Header Strip */}
                  <div className="rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-caption font-black uppercase tracking-wider text-info">
                        {language === "es" ? currentRegime.title_es : currentRegime.title_en}
                      </span>
                      <p className="text-caption text-text-primary font-medium">
                        {language === "es" ? currentRegime.description_es : currentRegime.description_en}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="rounded-[var(--radius-lg)] border border-info/30 bg-surface-1 px-3 py-1.5 text-center">
                        <span className="block text-caption font-extrabold uppercase text-text-muted">
                          {language === "es" ? "Frecuencia" : "Frequency"}
                        </span>
                        <span className="text-caption font-black text-info">
                          {currentRegime.weekly_frequency}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Drills Grid */}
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
                              <span className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface-2 px-2 py-0.5 text-caption font-black uppercase text-text-secondary">
                                Drill #{idx + 1} • {drill.category}
                              </span>
                              <span
                                className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-caption font-extrabold uppercase ${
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
                </div>
              )}

            </div>


            {/* SIMULATED IMPACT: BEFORE vs AFTER */}
            <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 text-text-primary p-6 shadow-soft space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-info text-text-inverse font-black shrink-0">
                    <Icon name="energy" className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-body sm:text-heading font-black tracking-tight text-text-primary">
                      {t("training_simulation_title")}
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
                    <span className="block text-caption font-bold text-text-muted uppercase">
                      {t("training_before")}
                    </span>
                    <span className="text-caption font-black text-danger">
                      {analysis.role_fulfillment.overall_score}% ({analysis.role_fulfillment.letter_grade})
                    </span>
                  </div>
                  <Icon name="arrowRight" className="h-5 w-5 text-info shrink-0" />
                  <div className="rounded-[var(--radius-lg)] border border-info bg-info px-3 py-1.5 text-center">
                    <span className="block text-caption font-bold text-text-inverse uppercase">
                      {t("training_after")}
                    </span>
                    <span className="text-caption font-black text-text-inverse">
                      {analysis.role_fulfillment.projected_score}% ({analysis.role_fulfillment.projected_grade})
                    </span>
                  </div>
                </div>
              </div>

              {/* Stat Deltas Comparison Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-2 p-3.5 space-y-1">
                  <span className="text-caption font-bold uppercase text-text-muted">{t("training_pts_label")}</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">{analysis.current_stats.pts}</span>
                    <span className="text-body font-black text-info">
                      {analysis.projected_stats.pts} PPG
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-2 p-3.5 space-y-1">
                  <span className="text-caption font-bold uppercase text-text-muted">{t("training_3p_label")}</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">
                      {Math.round((analysis.current_stats.fg3_pct || 0) * 1000) / 10}%
                    </span>
                    <span className="text-body font-black text-info">
                      {Math.round((analysis.projected_stats.fg3_pct || 0) * 1000) / 10}%
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-2 p-3.5 space-y-1">
                  <span className="text-caption font-bold uppercase text-text-muted">{t("training_tov_label")}</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-caption text-text-muted line-through">{analysis.current_stats.tov}</span>
                    <span className="text-body font-black text-success">
                      {analysis.projected_stats.tov} TOV
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-card)] border border-border-strong bg-surface-2 p-3.5 space-y-1">
                  <span className="text-caption font-bold uppercase text-text-muted">{t("training_fg_label")}</span>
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
