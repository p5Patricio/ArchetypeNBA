"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import {
  getVersusPlayers,
  getVersusMatchup,
  type VersusPlayerOption,
  type VersusMatchupResponse,
} from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { contrastTextClassForBg } from "@/lib/utils";
import { PageHeader } from "@/components/PageHeader";

function cleanStr(s: string) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’.\-_\s]/g, "")
    .trim();
}

type PresetMatchup = {
  p1: string;
  p2: string;
  label: string;
  s1?: string;
  s2?: string;
};

// Preset legendary rivalries for quick one-click battles
const PRESET_MATCHUPS: PresetMatchup[] = [
  { p1: "Michael Jordan", p2: "LeBron James", label: "Jordan '88 vs LeBron '13", s1: "1987-88", s2: "2012-13" },
  { p1: "LeBron James", p2: "Kobe Bryant", label: "LeBron '09 vs Kobe '06", s1: "2008-09", s2: "2005-06" },
  { p1: "Stephen Curry", p2: "Kobe Bryant", label: "Curry '16 vs Kobe '06", s1: "2015-16", s2: "2005-06" },
  { p1: "Shaquille O'Neal", p2: "Nikola Jokic", label: "Shaq '04 vs Jokic '24", s1: "2003-04", s2: "2023-24" },
  { p1: "Luka Doncic", p2: "Dwyane Wade", label: "Luka '24 vs Wade '09", s1: "2023-24", s2: "2008-09" },
  { p1: "Giannis Antetokounmpo", p2: "Kevin Durant", label: "Giannis '20 vs KD '14", s1: "2019-20", s2: "2013-14" },
  { p1: "Victor Wembanyama", p2: "Anthony Davis", label: "Wemby '24 vs AD '20", s1: "2023-24", s2: "2019-20" },
  { p1: "Dirk Nowitzki", p2: "Tim Duncan", label: "Dirk '06 vs Duncan '04", s1: "2005-06", s2: "2003-04" },
];

export default function VersusPage() {
  const { language, unitSystem, t } = usePreferences();
  const isEs = language === "es";

  const p1ListboxId = useId();
  const p2ListboxId = useId();
  const p1SearchId = useId();
  const p2SearchId = useId();
  const season1SelectId = useId();
  const season2SelectId = useId();
  const tabsId = useId();

  const p1ContainerRef = useRef<HTMLDivElement>(null);
  const p2ContainerRef = useRef<HTMLDivElement>(null);
  const p1TriggerRef = useRef<HTMLButtonElement>(null);
  const p2TriggerRef = useRef<HTMLButtonElement>(null);

  const [allPlayers, setAllPlayers] = useState<VersusPlayerOption[]>([]);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  // Selected player IDs & seasons
  const [player1Id, setPlayer1Id] = useState<number | null>(null);
  const [season1Id, setSeason1Id] = useState<number | null>(null);

  const [player2Id, setPlayer2Id] = useState<number | null>(null);
  const [season2Id, setSeason2Id] = useState<number | null>(null);

  // Search dropdown filters
  const [p1Search, setP1Search] = useState("");
  const [p2Search, setP2Search] = useState("");
  const [p1DropdownOpen, setP1DropdownOpen] = useState(false);
  const [p2DropdownOpen, setP2DropdownOpen] = useState(false);

  // Matchup calculation state
  const [matchup, setMatchup] = useState<VersusMatchupResponse | null>(null);
  const [loadingMatchup, setLoadingMatchup] = useState<boolean>(false);
  const [matchupError, setMatchupError] = useState<string | null>(null);

  // Active view tab in comparison: "dimensions" | "stats" | "accolades" | "tactics"
  const [activeTab, setActiveTab] = useState<"dimensions" | "stats" | "accolades" | "tactics">("dimensions");

  // Close player dropdowns on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (p1DropdownOpen && p1ContainerRef.current && !p1ContainerRef.current.contains(e.target as Node)) {
        setP1DropdownOpen(false);
      }
      if (p2DropdownOpen && p2ContainerRef.current && !p2ContainerRef.current.contains(e.target as Node)) {
        setP2DropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (p1DropdownOpen) {
          setP1DropdownOpen(false);
          p1TriggerRef.current?.focus();
        }
        if (p2DropdownOpen) {
          setP2DropdownOpen(false);
          p2TriggerRef.current?.focus();
        }
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [p1DropdownOpen, p2DropdownOpen]);

  // Robust accent-insensitive search finder
  const findPlayer = (name: string) => {
    const target = cleanStr(name);
    return (
      allPlayers.find((p) => cleanStr(p.player_name) === target) ||
      allPlayers.find((p) => cleanStr(p.player_name).includes(target) || target.includes(cleanStr(p.player_name)))
    );
  };

  // Load initial players catalog
  useEffect(() => {
    async function loadCatalog() {
      try {
        const data = await getVersusPlayers();
        setAllPlayers(data);

        // Find defaults: LeBron James vs Kobe Bryant or first two
        const p1Default = data.find((p) => cleanStr(p.player_name).includes("lebron")) || data[0];
        const p2Default = data.find((p) => cleanStr(p.player_name).includes("kobe")) || data[1] || data[0];

        if (p1Default) {
          setPlayer1Id(p1Default.player_id);
          setSeason1Id(p1Default.best_season_id);
        }
        if (p2Default) {
          setPlayer2Id(p2Default.player_id);
          setSeason2Id(p2Default.best_season_id);
        }
      } catch (err) {
        console.error("Error loading players for versus:", err);
      }
    }
    loadCatalog();
  }, []);

  // Fetch matchup whenever selection changes
  useEffect(() => {
    if (!player1Id || !player2Id) return;

    async function fetchMatchupData() {
      try {
        setLoadingMatchup(true);
        setMatchupError(null);
        const res = await getVersusMatchup(
          player1Id || undefined,
          undefined,
          season1Id || undefined,
          player2Id || undefined,
          undefined,
          season2Id || undefined
        );
        setMatchup(res);
      } catch (err: unknown) {
        console.error("Error fetching versus matchup:", err);
        setMatchupError(err instanceof Error ? err.message : t("page_error_title"));
      } finally {
        setLoadingMatchup(false);
      }
    }

    fetchMatchupData();
  }, [player1Id, season1Id, player2Id, season2Id, t]);

  // Selected player objects from list
  const selectedP1Obj = useMemo(
    () => allPlayers.find((p) => p.player_id === player1Id),
    [allPlayers, player1Id]
  );
  const selectedP2Obj = useMemo(
    () => allPlayers.find((p) => p.player_id === player2Id),
    [allPlayers, player2Id]
  );

  // Filtered dropdown results with accent normalization
  const filteredP1 = useMemo(() => {
    if (!p1Search.trim()) return allPlayers.slice(0, 8);
    const q = cleanStr(p1Search);
    return allPlayers
      .filter((p) => cleanStr(p.player_name).includes(q) || cleanStr(p.team_abbreviation).includes(q))
      .slice(0, 10);
  }, [allPlayers, p1Search]);

  const filteredP2 = useMemo(() => {
    if (!p2Search.trim()) return allPlayers.slice(0, 8);
    const q = cleanStr(p2Search);
    return allPlayers
      .filter((p) => cleanStr(p.player_name).includes(q) || cleanStr(p.team_abbreviation).includes(q))
      .slice(0, 10);
  }, [allPlayers, p2Search]);

  // Handler for quick presets
  const applyPreset = (preset: PresetMatchup) => {
    const p1 = findPlayer(preset.p1);
    const p2 = findPlayer(preset.p2);
    if (p1 && p2) {
      let s1 = p1.best_season_id;
      if (preset.s1) {
        const matchSeason = p1.seasons.find((s) => s.season_label === preset.s1);
        if (matchSeason) s1 = matchSeason.season_id;
      }
      let s2 = p2.best_season_id;
      if (preset.s2) {
        const matchSeason = p2.seasons.find((s) => s.season_label === preset.s2);
        if (matchSeason) s2 = matchSeason.season_id;
      }
      setPlayer1Id(p1.player_id);
      setSeason1Id(s1);
      setPlayer2Id(p2.player_id);
      setSeason2Id(s2);
    }
  };

  // Swap sides
  const swapPlayers = () => {
    const oldP1 = player1Id;
    const oldS1 = season1Id;
    setPlayer1Id(player2Id);
    setSeason1Id(season2Id);
    setPlayer2Id(oldP1);
    setSeason2Id(oldS1);
  };

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
      />

      <div className="">
        {/* ========================================================================= */}
        {/* HERO SECTION (Clean White / Warm Gradient consistent with ArchetypeNBA) */}
        {/* ========================================================================= */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-12 lg:py-16 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center text-center space-y-4">
              {/* Crown/Swords Pill Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-1 text-caption font-black text-accent shadow-soft">
                <Icon name="versus" className="h-3.5 w-3.5 text-accent" />
                <span>{isEs ? "COLISEO 1 VS 1 • SIMULADOR MACHINE LEARNING" : "1 VS 1 COLOSSEUM • MACHINE LEARNING SIMULATOR"}</span>
              </div>

              {/* Headline */}
              <PageHeader icon="versus" title={t("page_versus_title")} description={t("page_versus_subtitle")} />
{/* Quick Preset Matches */}
              <div className="pt-3 w-full max-w-4xl">
                <div className="flex items-center justify-center gap-1.5 text-caption font-mono font-bold uppercase tracking-wider text-text-secondary mb-2.5">
                  <Icon name="hot" className="h-3.5 w-3.5 text-accent" />
                  <span>{isEs ? "Duelos Legendarios Rápidos:" : "Legendary Matchup Presets:"}</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {PRESET_MATCHUPS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-3.5 py-2 text-caption font-bold text-text-primary shadow-soft transition hover:border-accent/30 hover:bg-accent/10 hover:text-accent cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* MAIN INTERACTIVE ARENA */}
        {/* ========================================================================= */}
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          
          {/* PLAYER & SEASON SELECTORS BAR */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            {/* Player 1 Selection Box (5 cols) */}
            <div className="md:col-span-5 rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 sm:p-5 shadow-soft">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-caption font-mono font-black uppercase tracking-wider text-accent flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  {isEs ? "JUGADOR 1 (LADO ROJO)" : "PLAYER 1 (RED CORNER)"}
                </span>
                {matchup?.player1.is_best_season && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-caption font-black text-warning shadow-soft">
                    <Icon name="star" className="h-3 w-3 fill-warning text-warning" />
                    {isEs ? "Mejor Temporada" : "Peak Season"}
                  </span>
                )}
              </div>

              {/* Player Search Trigger */}
              <div className="relative mb-3" ref={p1ContainerRef}>
                <button
                  ref={p1TriggerRef}
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={p1DropdownOpen}
                  aria-controls={p1ListboxId}
                  onClick={() => setP1DropdownOpen(!p1DropdownOpen)}
                  className="flex w-full min-h-11 items-center justify-between cursor-pointer rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3.5 py-2.5 text-left text-body font-extrabold text-text-primary hover:border-accent/30 hover:bg-surface-1 transition shadow-soft"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Icon name="search" className="h-4 w-4 text-text-muted shrink-0" />
                    <span className="truncate">{selectedP1Obj?.player_name || (isEs ? "Seleccionar jugador..." : "Select player...")}</span>
                  </div>
                  <Icon name="chevronDown" className="h-4 w-4 text-text-muted shrink-0" />
                </button>

                {p1DropdownOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1 w-full rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-2 shadow-raised">
                    <label htmlFor={p1SearchId} className="sr-only">
                      {t("versus_search_p1_aria")}
                    </label>
                    <input
                      id={p1SearchId}
                      type="search"
                      aria-label={t("versus_search_p1_aria")}
                      placeholder={isEs ? "Buscar jugador por nombre..." : "Search player by name..."}
                      value={p1Search}
                      onChange={(e) => setP1Search(e.target.value)}
                      className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-semibold text-text-primary placeholder:text-text-muted focus:border-accent/50 focus:bg-surface-1 mb-2"
                      autoFocus
                    />
                    <ul
                      id={p1ListboxId}
                      role="listbox"
                      tabIndex={0}
                      aria-label={t("versus_list_p1_aria")}
                      className="max-h-56 overflow-y-auto space-y-1"
                    >
                      {filteredP1.map((p) => {
                        const isSelected = p.player_id === player1Id;
                        return (
                          <li key={p.player_id} role="presentation">
                            <button
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setPlayer1Id(p.player_id);
                                setSeason1Id(p.best_season_id);
                                setP1DropdownOpen(false);
                                setP1Search("");
                                p1TriggerRef.current?.focus();
                              }}
                              className={`flex w-full min-h-11 items-center justify-between px-3 py-2 rounded-[var(--radius-lg)] cursor-pointer text-left text-caption font-bold transition ${
                                isSelected
                                  ? "bg-accent text-text-inverse"
                                  : "text-text-primary hover:bg-surface-2 hover:text-text-primary"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-caption font-mono uppercase px-1.5 py-0.5 rounded-[var(--radius-xs)] ${
                                    isSelected
                                      ? "bg-text-inverse/15 text-text-inverse"
                                      : "bg-surface-2 text-text-secondary"
                                  }`}
                                >
                                  {p.team_abbreviation}
                                </span>
                                <span>{p.player_name}</span>
                              </div>
                              <span
                                className={`text-caption font-mono ${
                                  isSelected ? "text-text-inverse" : "text-warning"
                                }`}
                              >
                                {t("common_peak_short")}: {p.best_season_label}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Season Selector */}
              {selectedP1Obj && (
                <div>
                  <label
                    htmlFor={season1SelectId}
                    className="block text-caption font-mono font-bold uppercase text-text-secondary mb-1"
                  >
                    {isEs ? "Temporada a Evaluar:" : "Season to Evaluate:"}
                  </label>
                  <select
                    id={season1SelectId}
                    value={season1Id || selectedP1Obj.best_season_id}
                    onChange={(e) => setSeason1Id(Number(e.target.value))}
                    className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-bold text-text-primary focus:border-accent/50 focus:bg-surface-1 shadow-soft"
                  >
                    {selectedP1Obj.seasons.map((s) => (
                      <option key={s.season_id} value={s.season_id}>
                        {s.season_label} ({s.team_abbreviation}) — {s.pts_pg} PPG, {s.reb_pg} RPG, {s.ast_pg} APG
                        {s.is_best_season ? ` ${t("versus_peak_tag")}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Center Swap Action Button (2 cols) */}
            <div className="md:col-span-2 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={swapPlayers}
                aria-label={t("versus_swap_aria")}
                className="group flex h-12 w-12 items-center justify-center rounded-full border-2 border-border-subtle bg-surface-1 text-text-secondary shadow-soft transition hover:border-accent/30 hover:bg-accent/10 hover:text-accent hover:scale-105 active:scale-95 cursor-pointer"
                title={t("versus_swap_aria")}
              >
                <Icon name="swap" className="h-5 w-5 transition-transform group-hover:rotate-180 duration-300" />
              </button>
              <span className="text-caption font-mono font-bold text-text-muted uppercase mt-1">
                {isEs ? "Invertir" : "Swap"}
              </span>
            </div>

            {/* Player 2 Selection Box (5 cols) */}
            <div className="md:col-span-5 rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 sm:p-5 shadow-soft">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-caption font-mono font-black uppercase tracking-wider text-info flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-info" aria-hidden="true" />
                  {isEs ? "JUGADOR 2 (LADO AZUL)" : "PLAYER 2 (BLUE CORNER)"}
                </span>
                {matchup?.player2.is_best_season && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-caption font-black text-warning shadow-soft">
                    <Icon name="star" className="h-3 w-3 fill-warning text-warning" />
                    {isEs ? "Mejor Temporada" : "Peak Season"}
                  </span>
                )}
              </div>

              {/* Player Search Trigger */}
              <div className="relative mb-3" ref={p2ContainerRef}>
                <button
                  ref={p2TriggerRef}
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={p2DropdownOpen}
                  aria-controls={p2ListboxId}
                  onClick={() => setP2DropdownOpen(!p2DropdownOpen)}
                  className="flex w-full min-h-11 items-center justify-between cursor-pointer rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3.5 py-2.5 text-left text-body font-extrabold text-text-primary hover:border-info/30 hover:bg-surface-1 transition shadow-soft"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Icon name="search" className="h-4 w-4 text-text-muted shrink-0" />
                    <span className="truncate">{selectedP2Obj?.player_name || (isEs ? "Seleccionar jugador..." : "Select player...")}</span>
                  </div>
                  <Icon name="chevronDown" className="h-4 w-4 text-text-muted shrink-0" />
                </button>

                {p2DropdownOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1 w-full rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-2 shadow-raised">
                    <label htmlFor={p2SearchId} className="sr-only">
                      {t("versus_search_p2_aria")}
                    </label>
                    <input
                      id={p2SearchId}
                      type="search"
                      aria-label={t("versus_search_p2_aria")}
                      placeholder={isEs ? "Buscar jugador por nombre..." : "Search player by name..."}
                      value={p2Search}
                      onChange={(e) => setP2Search(e.target.value)}
                      className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-semibold text-text-primary placeholder:text-text-muted focus:border-info/50 focus:bg-surface-1 mb-2"
                      autoFocus
                    />
                    <ul
                      id={p2ListboxId}
                      role="listbox"
                      tabIndex={0}
                      aria-label={t("versus_list_p2_aria")}
                      className="max-h-56 overflow-y-auto space-y-1"
                    >
                      {filteredP2.map((p) => {
                        const isSelected = p.player_id === player2Id;
                        return (
                          <li key={p.player_id} role="presentation">
                            <button
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setPlayer2Id(p.player_id);
                                setSeason2Id(p.best_season_id);
                                setP2DropdownOpen(false);
                                setP2Search("");
                                p2TriggerRef.current?.focus();
                              }}
                              className={`flex w-full min-h-11 items-center justify-between px-3 py-2 rounded-[var(--radius-lg)] cursor-pointer text-left text-caption font-bold transition ${
                                isSelected
                                  ? "bg-info text-text-inverse"
                                  : "text-text-primary hover:bg-surface-2 hover:text-text-primary"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-caption font-mono uppercase px-1.5 py-0.5 rounded-[var(--radius-xs)] ${
                                    isSelected
                                      ? "bg-text-inverse/15 text-text-inverse"
                                      : "bg-surface-2 text-text-secondary"
                                  }`}
                                >
                                  {p.team_abbreviation}
                                </span>
                                <span>{p.player_name}</span>
                              </div>
                              <span
                                className={`text-caption font-mono ${
                                  isSelected ? "text-text-inverse" : "text-warning"
                                }`}
                              >
                                {t("common_peak_short")}: {p.best_season_label}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Season Selector */}
              {selectedP2Obj && (
                <div>
                  <label
                    htmlFor={season2SelectId}
                    className="block text-caption font-mono font-bold uppercase text-text-secondary mb-1"
                  >
                    {isEs ? "Temporada a Evaluar:" : "Season to Evaluate:"}
                  </label>
                  <select
                    id={season2SelectId}
                    value={season2Id || selectedP2Obj.best_season_id}
                    onChange={(e) => setSeason2Id(Number(e.target.value))}
                    className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-bold text-text-primary focus:border-info/50 focus:bg-surface-1 shadow-soft"
                  >
                    {selectedP2Obj.seasons.map((s) => (
                      <option key={s.season_id} value={s.season_id}>
                        {s.season_label} ({s.team_abbreviation}) — {s.pts_pg} PPG, {s.reb_pg} RPG, {s.ast_pg} APG
                        {s.is_best_season ? ` ${t("versus_peak_tag")}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* HEAD-TO-HEAD CARDS & PREDICTION SCOREBOARD */}
          {/* ========================================================================= */}
          {loadingMatchup ? (
            <div className="flex flex-col items-center justify-center py-20 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 shadow-soft">
              <Icon name="versus" className="h-10 w-10 text-accent animate-spin mb-4" />
              <p className="text-body font-mono font-bold text-text-secondary">
                {isEs ? "Simulando duelo táctico y calculando métricas 1v1..." : "Simulating 1v1 matchup and computing tactical dimensions..."}
              </p>
            </div>
          ) : matchupError ? (
            <div role="alert" className="p-6 rounded-[var(--radius-card)] border border-danger/30 bg-danger/10 text-danger text-center font-medium shadow-soft">
              {matchupError}
            </div>
          ) : matchup ? (
            <>
              {/* LARGE GIANT DISPLAY CARDS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                
                {/* Player 1 Card (Left - 5 cols) */}
                <div className="lg:col-span-5 rounded-[var(--radius-xl)] border-2 border-accent/30 bg-surface-1 p-6 flex flex-col justify-between shadow-soft hover:border-accent/30 transition">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="rounded-[var(--radius-md)] bg-accent/10 border border-accent/30 px-2.5 py-1 text-caption font-mono font-black text-accent">
                        {matchup.player1.team_abbreviation} • {matchup.player1.selected_season_label}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-caption font-black uppercase shadow-soft ${contrastTextClassForBg(matchup.player1.archetype_color)}`}
                        style={{ backgroundColor: matchup.player1.archetype_color }}
                      >
                        {isEs ? matchup.player1.archetype_es : matchup.player1.archetype_en}
                      </span>
                    </div>

                    <h2 className="text-title sm:text-title font-black text-text-primary tracking-tight">
                      {matchup.player1.player_name}
                    </h2>
                    <div className="flex items-center gap-3 text-caption font-mono font-bold text-text-secondary mt-1">
                      <span>{matchup.player1.position}</span>
                      <span>•</span>
                      <span>{unitSystem === "metric" ? `${matchup.player1.height_cm} cm` : matchup.player1.height}</span>
                      <span>•</span>
                      <span>{unitSystem === "metric" ? `${matchup.player1.weight_kg} kg` : matchup.player1.weight}</span>
                    </div>
                  </div>

                  {/* High-Res Player Headshot */}
                  <div className="relative my-6 mx-auto h-64 sm:h-80 w-full max-w-[280px] sm:max-w-[320px]">
                    <Image
                      src={matchup.player1.headshot_url}
                      alt={matchup.player1.player_name}
                      fill
                      className="object-contain drop-shadow-[0_15px_25px_rgba(249,115,22,0.2)] transition-transform duration-500 hover:scale-105"
                      priority
                      unoptimized
                    />
                  </div>

                  {/* Player 1 Stats Summary Pill */}
                  <div className="grid grid-cols-4 gap-2 pt-4 border-t border-border-subtle text-center">
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">PTS</span>
                      <span className="text-body font-black text-text-primary">{matchup.player1.stats.pts_pg}</span>
                    </div>
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">REB</span>
                      <span className="text-body font-black text-text-primary">{matchup.player1.stats.reb_pg}</span>
                    </div>
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">AST</span>
                      <span className="text-body font-black text-text-primary">{matchup.player1.stats.ast_pg}</span>
                    </div>
                    <div className="bg-accent/10 rounded-[var(--radius-card)] p-2.5 border border-accent/30">
                      <span className="block text-caption font-mono font-bold text-accent uppercase">PER</span>
                      <span className="text-body font-black text-accent">{matchup.player1.stats.per || "—"}</span>
                    </div>
                  </div>
                </div>

                {/* Center Matchup Hub (2 cols) */}
                <div className="lg:col-span-2 flex flex-col justify-center items-center rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-5 shadow-soft text-center">
                  <div className="w-full space-y-4">
                    {/* Swords Icon */}
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[var(--radius-card)] bg-accent/10 border border-accent/30 text-accent shadow-soft">
                      <Icon name="versus" className="h-6 w-6" />
                    </div>

                    <div>
                      <span className="text-caption font-mono font-black uppercase tracking-widest text-text-muted block mb-1">
                        {isEs ? "PROYECCIÓN 1v1" : "1v1 PREDICTION"}
                      </span>

                      {/* Projected Score to 21 */}
                      <div className="my-2 py-2.5 px-3 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2">
                        <div className="text-caption font-mono font-bold text-text-secondary uppercase mb-1">
                          {isEs ? "Marcador a 21 Pts" : "Game to 21 Pts"}
                        </div>
                        <div className="text-title font-black tracking-tight text-text-primary flex items-center justify-center gap-2">
                          <span className={matchup.simulation.p1_win_prob >= 50 ? "text-accent" : "text-text-muted"}>
                            {matchup.simulation.projected_score_p1}
                          </span>
                          <span className="text-text-muted">-</span>
                          <span className={matchup.simulation.p2_win_prob >= 50 ? "text-info" : "text-text-muted"}>
                            {matchup.simulation.projected_score_p2}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Win Probability Percentages */}
                    <div>
                      <div className="flex justify-between text-caption font-mono font-black mb-1.5">
                        <span className="text-accent">{matchup.simulation.p1_win_prob}%</span>
                        <span className="text-info">{matchup.simulation.p2_win_prob}%</span>
                      </div>
                      {/* Dual Progress Bar (transform: scaleX only, no width layout thrash) */}
                      <div
                        role="img"
                        aria-label={t("versus_win_prob_aria", {
                          p1: matchup.player1.player_name,
                          p1Prob: matchup.simulation.p1_win_prob,
                          p2: matchup.player2.player_name,
                          p2Prob: matchup.simulation.p2_win_prob,
                        })}
                        className="relative h-3 w-full rounded-full bg-info overflow-hidden border border-border-subtle"
                      >
                        <div
                          className="h-full w-full origin-left bg-accent transition-transform duration-500"
                          style={{
                            transform: `scaleX(${Math.min(100, Math.max(0, matchup.simulation.p1_win_prob)) / 100})`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Winner Crown Banner */}
                    <div className="pt-3 border-t border-border-subtle">
                      <span className="text-caption font-mono font-bold text-text-secondary uppercase block mb-1">
                        {isEs ? "Ganador Proyectado" : "Projected Winner"}
                      </span>
                      <div className="inline-flex items-center gap-1.5 text-caption font-black text-warning bg-warning/10 border border-warning/30 px-3 py-1.5 rounded-[var(--radius-lg)] shadow-soft">
                        <Icon name="champion" className="h-3.5 w-3.5 text-warning" />
                        <span className="truncate max-w-[125px]">{matchup.simulation.predicted_winner_name}</span>
                      </div>
                      <div className="text-caption font-mono text-text-secondary mt-2">
                        {isEs ? "Serie al mejor de 7:" : "Best-of-7 Series:"}{" "}
                        <strong className="text-text-primary">{matchup.simulation.series_score}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Player 2 Card (Right - 5 cols) */}
                <div className="lg:col-span-5 rounded-[var(--radius-xl)] border-2 border-info/30 bg-surface-1 p-6 flex flex-col justify-between shadow-soft hover:border-info/30 transition">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="rounded-[var(--radius-md)] bg-info/10 border border-info/30 px-2.5 py-1 text-caption font-mono font-black text-info">
                        {matchup.player2.team_abbreviation} • {matchup.player2.selected_season_label}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-caption font-black uppercase shadow-soft ${contrastTextClassForBg(matchup.player2.archetype_color)}`}
                        style={{ backgroundColor: matchup.player2.archetype_color }}
                      >
                        {isEs ? matchup.player2.archetype_es : matchup.player2.archetype_en}
                      </span>
                    </div>

                    <h2 className="text-title sm:text-title font-black text-text-primary tracking-tight">
                      {matchup.player2.player_name}
                    </h2>
                    <div className="flex items-center gap-3 text-caption font-mono font-bold text-text-secondary mt-1">
                      <span>{matchup.player2.position}</span>
                      <span>•</span>
                      <span>{unitSystem === "metric" ? `${matchup.player2.height_cm} cm` : matchup.player2.height}</span>
                      <span>•</span>
                      <span>{unitSystem === "metric" ? `${matchup.player2.weight_kg} kg` : matchup.player2.weight}</span>
                    </div>
                  </div>

                  {/* High-Res Player Headshot */}
                  <div className="relative my-6 mx-auto h-64 sm:h-80 w-full max-w-[280px] sm:max-w-[320px]">
                    <Image
                      src={matchup.player2.headshot_url}
                      alt={matchup.player2.player_name}
                      fill
                      className="object-contain drop-shadow-[0_15px_25px_rgba(56,189,248,0.2)] transition-transform duration-500 hover:scale-105"
                      priority
                      unoptimized
                    />
                  </div>

                  {/* Player 2 Stats Summary Pill */}
                  <div className="grid grid-cols-4 gap-2 pt-4 border-t border-border-subtle text-center">
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">PTS</span>
                      <span className="text-body font-black text-text-primary">{matchup.player2.stats.pts_pg}</span>
                    </div>
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">REB</span>
                      <span className="text-body font-black text-text-primary">{matchup.player2.stats.reb_pg}</span>
                    </div>
                    <div className="bg-surface-2 rounded-[var(--radius-card)] p-2.5 border border-border-subtle">
                      <span className="block text-caption font-mono font-bold text-text-secondary uppercase">AST</span>
                      <span className="text-body font-black text-text-primary">{matchup.player2.stats.ast_pg}</span>
                    </div>
                    <div className="bg-info/10 rounded-[var(--radius-card)] p-2.5 border border-info/30">
                      <span className="block text-caption font-mono font-bold text-info uppercase">PER</span>
                      <span className="text-body font-black text-info">{matchup.player2.stats.per || "—"}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* TACTICAL NAVIGATION TABS */}
              {/* ========================================================================= */}
              <div
                role="tablist"
                aria-label={t("versus_tabs_aria")}
                className="flex flex-wrap items-center justify-center gap-2 pt-2"
              >
                <button
                  type="button"
                  role="tab"
                  id={`${tabsId}-tab-dimensions`}
                  aria-selected={activeTab === "dimensions"}
                  aria-controls={`${tabsId}-panel-dimensions`}
                  onClick={() => setActiveTab("dimensions")}
                  className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                    activeTab === "dimensions"
                      ? "bg-accent text-text-inverse shadow-soft"
                      : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                  }`}
                >
                  <Icon name="metric" className="h-4 w-4" />
                  {isEs ? "7 Dimensiones Tácticas 1v1" : "7 Tactical 1v1 Dimensions"}
                </button>

                <button
                  type="button"
                  role="tab"
                  id={`${tabsId}-tab-stats`}
                  aria-selected={activeTab === "stats"}
                  aria-controls={`${tabsId}-panel-stats`}
                  onClick={() => setActiveTab("stats")}
                  className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                    activeTab === "stats"
                      ? "bg-accent text-text-inverse shadow-soft"
                      : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                  }`}
                >
                  <Icon name="goal" className="h-4 w-4" />
                  {isEs ? "Comparativa Estadística Completa" : "Complete Stats Face-Off"}
                </button>

                <button
                  type="button"
                  role="tab"
                  id={`${tabsId}-tab-accolades`}
                  aria-selected={activeTab === "accolades"}
                  aria-controls={`${tabsId}-panel-accolades`}
                  onClick={() => setActiveTab("accolades")}
                  className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                    activeTab === "accolades"
                      ? "bg-accent text-text-inverse shadow-soft"
                      : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                  }`}
                >
                  <Icon name="honors" className="h-4 w-4" />
                  {isEs ? "Vitrina de Títulos & Palmarés" : "Trophy Cabinet & Honors"}
                </button>

                <button
                  type="button"
                  role="tab"
                  id={`${tabsId}-tab-tactics`}
                  aria-selected={activeTab === "tactics"}
                  aria-controls={`${tabsId}-panel-tactics`}
                  onClick={() => setActiveTab("tactics")}
                  className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                    activeTab === "tactics"
                      ? "bg-accent text-text-inverse shadow-soft"
                      : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                  }`}
                >
                  <Icon name="energy" className="h-4 w-4" />
                  {isEs ? "Informe de Scouting & Claves" : "Scouting Report & Keys"}
                </button>
              </div>

              {/* ========================================================================= */}
              {/* TAB 1: 7 DIMENSIONES TÁCTICAS */}
              {/* ========================================================================= */}
              {activeTab === "dimensions" && (
                <div
                  role="tabpanel"
                  id={`${tabsId}-panel-dimensions`}
                  aria-labelledby={`${tabsId}-tab-dimensions`}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-4">
                    <div>
                      <h3 className="text-heading font-extrabold text-text-primary flex items-center gap-2">
                        <Icon name="metric" className="h-5 w-5 text-accent" />
                        {isEs ? "Evaluación Multidimensional de Duelo 1 vs 1" : "Multi-Dimensional 1v1 Duel Evaluation"}
                      </h3>
                      <p className="text-caption text-text-secondary mt-0.5">
                        {isEs
                          ? "Puntuación de 0 a 100 en cada área fundamental del básquetbol individual."
                          : "0-100 rating scale across each foundational area of one-on-one basketball."}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-caption font-mono font-black">
                      <span className="flex items-center gap-1.5 text-accent">
                        <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-accent" />
                        {matchup.player1.player_name}
                      </span>
                      <span className="flex items-center gap-1.5 text-info">
                        <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-info" />
                        {matchup.player2.player_name}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {matchup.simulation.dimensions.map((dim) => {
                      const p1Wins = dim.p1_score >= dim.p2_score;
                      return (
                        <div key={dim.key} className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 sm:p-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                            <div>
                              <span className="text-body font-black text-text-primary block">
                                {isEs ? dim.name_es : dim.name_en}
                              </span>
                              <span className="text-caption text-text-secondary">
                                {isEs ? dim.description_es : dim.description_en}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 font-mono text-caption font-black">
                              <span className={`px-2.5 py-1 rounded-[var(--radius-md)] ${p1Wins ? "bg-accent/10 text-accent font-extrabold border border-accent/30" : "bg-surface-1 text-text-secondary border border-border-subtle"}`}>
                                {dim.p1_score}
                              </span>
                              <span className="text-text-muted">vs</span>
                              <span className={`px-2.5 py-1 rounded-[var(--radius-md)] ${!p1Wins ? "bg-info/10 text-info font-extrabold border border-info/30" : "bg-surface-1 text-text-secondary border border-border-subtle"}`}>
                                {dim.p2_score}
                              </span>
                            </div>
                          </div>

                          {/* Dual Progress Bar (transform: scaleX only) */}
                          <div className="grid grid-cols-2 gap-3 mt-3">
                            <div className="h-3 w-full bg-surface-3 rounded-full overflow-hidden">
                              <div
                                className="h-full w-full origin-right bg-accent rounded-full transition-transform duration-500"
                                style={{
                                  transform: `scaleX(${Math.min(100, Math.max(0, dim.p1_score)) / 100})`,
                                }}
                              />
                            </div>
                            <div className="h-3 w-full bg-surface-3 rounded-full overflow-hidden">
                              <div
                                className="h-full w-full origin-left bg-info rounded-full transition-transform duration-500"
                                style={{
                                  transform: `scaleX(${Math.min(100, Math.max(0, dim.p2_score)) / 100})`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB 2: COMPARATIVA ESTADÍSTICA COMPLETA */}
              {/* ========================================================================= */}
              {activeTab === "stats" && (
                <div
                  role="tabpanel"
                  id={`${tabsId}-panel-stats`}
                  aria-labelledby={`${tabsId}-tab-stats`}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft"
                >
                  <div className="mb-6 border-b border-border-subtle pb-4">
                    <h3 className="text-heading font-extrabold text-text-primary flex items-center gap-2">
                      <Icon name="goal" className="h-5 w-5 text-accent" />
                      {isEs ? "Comparativa Estadística Cara a Cara" : "Head-to-Head Statistics Comparison"}
                    </h3>
                    <p className="text-caption text-text-secondary mt-0.5">
                      {isEs
                        ? "Valores reales por partido y métricas de eficiencia avanzada para la temporada elegida."
                        : "Actual per-game and advanced metrics recorded for each player's selected season."}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-caption font-mono">
                      <thead>
                        <tr className="border-b border-border-subtle text-text-secondary uppercase text-caption">
                          <th className="pb-3 text-accent font-black">{matchup.player1.player_name}</th>
                          <th className="pb-3 text-center text-text-primary font-bold">{t("versus_metric_col")}</th>
                          <th className="pb-3 text-right text-info font-black">{matchup.player2.player_name}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {matchup.stat_comparisons.map((stat) => {
                          const p1Leader = stat.leader === 1;
                          const p2Leader = stat.leader === 2;

                          const formatVal = (v: number, type: string) => {
                            if (type === "percent") return `${v.toFixed(1)}%`;
                            if (type === "float3") return v.toFixed(3);
                            if (type === "integer") return Math.round(v);
                            return v.toFixed(1);
                          };

                          return (
                            <tr key={stat.category_key} className="hover:bg-surface-2 transition">
                              {/* P1 Value */}
                              <td className="py-3 font-bold text-body">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-md)] ${
                                    p1Leader
                                      ? "bg-success/10 text-success font-black border border-success/30 shadow-soft"
                                      : "text-text-secondary"
                                  }`}
                                >
                                  {p1Leader && <Icon name="check" className="h-3.5 w-3.5 text-success" />}
                                  {formatVal(stat.p1_value, stat.format_type)}
                                </span>
                              </td>

                              {/* Stat Label */}
                              <td className="py-3 text-center font-sans font-extrabold text-text-primary">
                                {isEs ? stat.label_es : stat.label_en}
                              </td>

                              {/* P2 Value */}
                              <td className="py-3 text-right font-bold text-body">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-md)] ${
                                    p2Leader
                                      ? "bg-success/10 text-success font-black border border-success/30 shadow-soft"
                                      : "text-text-secondary"
                                  }`}
                                >
                                  {formatVal(stat.p2_value, stat.format_type)}
                                  {p2Leader && <Icon name="check" className="h-3.5 w-3.5 text-success" />}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB 3: VITRINA DE TÍTULOS & PALMARÉS */}
              {/* ========================================================================= */}
              {activeTab === "accolades" && (
                <div
                  role="tabpanel"
                  id={`${tabsId}-panel-accolades`}
                  aria-labelledby={`${tabsId}-tab-accolades`}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6"
                >
                  <div className="border-b border-border-subtle pb-4">
                    <h3 className="text-heading font-extrabold text-text-primary flex items-center gap-2">
                      <Icon name="honors" className="h-5 w-5 text-warning" />
                      {isEs ? "Vitrina de Títulos, Anillos & Galardones Históricos" : "Career Championship Rings & Major Accolades"}
                    </h3>
                    <p className="text-caption text-text-secondary mt-0.5">
                      {isEs
                        ? "Comparativa de títulos colectivos e individuales a lo largo de toda la trayectoria."
                        : "Total career achievements, NBA championship rings, and individual accolades."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {matchup.accolades_comparisons.map((acc) => {
                      const p1Lead = acc.leader === 1;
                      const p2Lead = acc.leader === 2;

                      return (
                        <div
                          key={acc.category_key}
                          className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 flex items-center justify-between shadow-soft hover:bg-surface-1 hover:border-warning/30 transition"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-[var(--radius-lg)] bg-warning/10 border border-warning/30 flex items-center justify-center shadow-soft">
                              <Icon name="champion" className="h-5 w-5 text-warning" />
                            </div>
                            <div>
                              <span className="text-caption font-black text-text-primary block">
                                {isEs ? acc.label_es : acc.label_en}
                              </span>
                              <span className="text-caption text-text-secondary font-mono">
                                {acc.diff === 0
                                  ? isEs ? "Empate histórico" : "All-time Tie"
                                  : p1Lead
                                  ? `+${acc.diff} ${matchup.player1.player_name}`
                                  : `+${Math.abs(acc.diff)} ${matchup.player2.player_name}`}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 font-mono">
                            <span
                              className={`px-3 py-1 rounded-[var(--radius-lg)] text-body font-black ${
                                p1Lead
                                  ? "bg-warning/10 text-warning border border-warning/30 shadow-soft"
                                  : "bg-surface-1 text-text-secondary border border-border-subtle"
                              }`}
                            >
                              {acc.p1_value}
                            </span>
                            <span className="text-text-muted font-bold">:</span>
                            <span
                              className={`px-3 py-1 rounded-[var(--radius-lg)] text-body font-black ${
                                p2Lead
                                  ? "bg-warning/10 text-warning border border-warning/30 shadow-soft"
                                  : "bg-surface-1 text-text-secondary border border-border-subtle"
                              }`}
                            >
                              {acc.p2_value}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* TAB 4: INFORME TÁCTICO DE SCOUTING */}
              {/* ========================================================================= */}
              {activeTab === "tactics" && (
                <div
                  role="tabpanel"
                  id={`${tabsId}-panel-tactics`}
                  aria-labelledby={`${tabsId}-tab-tactics`}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6"
                >
                  <div>
                    <h3 className="text-heading font-extrabold text-text-primary flex items-center gap-2 mb-3">
                      <Icon name="energy" className="h-5 w-5 text-accent" />
                      {isEs ? "Diagnóstico & Claves del Simulador" : "Tactical Simulator Scouting Diagnosis"}
                    </h3>
                    <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-5 text-body sm:text-body text-text-primary leading-relaxed font-medium shadow-soft">
                      {isEs ? matchup.simulation.tactical_summary_es : matchup.simulation.tactical_summary_en}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* P1 Advantages */}
                    <div className="rounded-[var(--radius-card)] border border-accent/30 bg-accent/10 p-5 shadow-soft">
                      <h4 className="text-caption font-mono font-black text-accent uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Icon name="hot" className="h-4 w-4 text-accent" />
                        {isEs ? `Ventajas Clave: ${matchup.player1.player_name}` : `Key Advantages: ${matchup.player1.player_name}`}
                      </h4>
                      <ul className="space-y-2 text-caption font-semibold text-text-primary">
                        {matchup.simulation.key_advantages_p1.map((adv, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Icon name="statusOk" className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                            <span>{adv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* P2 Advantages */}
                    <div className="rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-5 shadow-soft">
                      <h4 className="text-caption font-mono font-black text-info uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Icon name="hot" className="h-4 w-4 text-info" />
                        {isEs ? `Ventajas Clave: ${matchup.player2.player_name}` : `Key Advantages: ${matchup.player2.player_name}`}
                      </h4>
                      <ul className="space-y-2 text-caption font-semibold text-text-primary">
                        {matchup.simulation.key_advantages_p2.map((adv, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Icon name="statusOk" className="h-4 w-4 text-info shrink-0 mt-0.5" />
                            <span>{adv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
