"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { HorizontalCourt } from "@/components/HorizontalCourt";
import { MatchMomentumChart } from "@/components/MatchMomentumChart";
import {
  getVersusPlayers,
  getLineupPresets,
  evaluateLineup,
  simulate5v5Matchup,
  type VersusPlayerOption,
  type ClassicPresetLineup,
  type LineupSlotRequest,
  type LineupSlotDetail,
  type LineupTeamEvaluationResponse,
  type Lineup5v5SimulationResponse,
} from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { PageHeader } from "@/components/PageHeader";

function cleanStr(s: string) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’.\-_\s]/g, "")
    .trim();
}

export default function LineupPage() {
  const { language, t } = usePreferences();
  const isEs = language === "es";

  const tabsId = useId();
  const modalTitleId = useId();
  const modalSearchId = useId();
  const modalSeasonSelectId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const [allPlayers, setAllPlayers] = useState<VersusPlayerOption[]>([]);
  const [presets, setPresets] = useState<ClassicPresetLineup[]>([]);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  // Team 1 (Home) & Team 2 (Away) lineups
  const [team1Name, setTeam1Name] = useState<string>("USA All-Time Dream Team");
  const [team1SlotsReq, setTeam1SlotsReq] = useState<LineupSlotRequest[]>([]);
  const [team1Eval, setTeam1Eval] = useState<LineupTeamEvaluationResponse | null>(null);

  const [team2Name, setTeam2Name] = useState<string>("World All-Time Legends");
  const [team2SlotsReq, setTeam2SlotsReq] = useState<LineupSlotRequest[]>([]);
  const [team2Eval, setTeam2Eval] = useState<LineupTeamEvaluationResponse | null>(null);

  // Simulation state
  const [simulation, setSimulation] = useState<Lineup5v5SimulationResponse | null>(null);
  const [simulating, setSimulating] = useState<boolean>(false);

  // Player selection modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [selectedTeamSide, setSelectedTeamSide] = useState<1 | 2>(1);
  const [selectedPosition, setSelectedPosition] = useState<string>("PG");
  const [playerSearch, setPlayerSearch] = useState<string>("");
  const [modalPlayerId, setModalPlayerId] = useState<number | null>(null);
  const [modalSeasonId, setModalSeasonId] = useState<number | null>(null);

  // Active view tab: "chemistry" | "simulation" | "boxscore"
  const [activeTab, setActiveTab] = useState<"chemistry" | "simulation" | "boxscore">("chemistry");

  // Load catalog & initial presets
  useEffect(() => {
    async function loadData() {
      try {
        const [playersData, presetsData] = await Promise.all([
          getVersusPlayers(),
          getLineupPresets(),
        ]);
        setAllPlayers(playersData);
        setPresets(presetsData);

        // Load Default Preset: USA Dream Team (t1) vs World Legends (t2)
        const usaPreset = presetsData.find((p) => p.id === "all_time_usa") || presetsData[0];
        const worldPreset = presetsData.find((p) => p.id === "all_time_world") || presetsData[1] || presetsData[0];

        if (usaPreset) {
          setTeam1Name(usaPreset.name);
          setTeam1SlotsReq(usaPreset.slots);
        }
        if (worldPreset) {
          setTeam2Name(worldPreset.name);
          setTeam2SlotsReq(worldPreset.slots);
        }
      } catch (err) {
        console.error("Error loading initial lineup data:", err);
      }
    }
    loadData();
  }, []);

  // Re-evaluate Team 1 whenever its slots change
  useEffect(() => {
    if (team1SlotsReq.length === 0) {
      setTeam1Eval(null);
      return;
    }
    evaluateLineup({ team_name: team1Name, slots: team1SlotsReq })
      .then(setTeam1Eval)
      .catch(console.error);
  }, [team1SlotsReq, team1Name]);

  // Re-evaluate Team 2 whenever its slots change
  useEffect(() => {
    if (team2SlotsReq.length === 0) {
      setTeam2Eval(null);
      return;
    }
    evaluateLineup({ team_name: team2Name, slots: team2SlotsReq })
      .then(setTeam2Eval)
      .catch(console.error);
  }, [team2SlotsReq, team2Name]);

  // Run full 5v5 game simulation
  const handleSimulateGame = async () => {
    if (team1SlotsReq.length === 0 || team2SlotsReq.length === 0) return;
    try {
      setSimulating(true);
      const simRes = await simulate5v5Matchup(
        { team_name: team1Name, slots: team1SlotsReq },
        { team_name: team2Name, slots: team2SlotsReq }
      );
      setSimulation(simRes);
      setActiveTab("simulation");
    } catch (err) {
      console.error("Simulation failed:", err);
    } finally {
      setSimulating(false);
    }
  };

  // Quick Preset Loader
  const loadPresetIntoTeam = (preset: ClassicPresetLineup, teamIndex: 1 | 2) => {
    if (teamIndex === 1) {
      setTeam1Name(preset.name);
      setTeam1SlotsReq(preset.slots);
    } else {
      setTeam2Name(preset.name);
      setTeam2SlotsReq(preset.slots);
    }
  };

  const closeModal = useCallback(() => {
    setModalOpen(false);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && typeof opener.focus === "function") {
      requestAnimationFrame(() => opener.focus());
    }
  }, []);

  // Modal Escape key and Tab focus trap
  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen, closeModal]);

  // Slot click handler to open player picker modal
  const handleSlotClick = (teamIndex: 1 | 2, pos: string, currentSlot: LineupSlotDetail | null) => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setSelectedTeamSide(teamIndex);
    setSelectedPosition(pos);
    if (currentSlot) {
      setModalPlayerId(currentSlot.player_id);
      setModalSeasonId(currentSlot.season_id);
    } else {
      setModalPlayerId(null);
      setModalSeasonId(null);
    }
    setPlayerSearch("");
    setModalOpen(true);
  };

  // Remove player from slot
  const handleRemovePlayer = (teamIndex: 1 | 2, pos: string) => {
    if (teamIndex === 1) {
      setTeam1SlotsReq((prev) => prev.filter((s) => s.position !== pos));
    } else {
      setTeam2SlotsReq((prev) => prev.filter((s) => s.position !== pos));
    }
  };

  // Confirm player selection in modal
  const handleSaveModalSlot = () => {
    if (!modalPlayerId) return;

    const newSlot: LineupSlotRequest = {
      position: selectedPosition,
      player_id: modalPlayerId,
      season_id: modalSeasonId || undefined,
    };

    if (selectedTeamSide === 1) {
      setTeam1SlotsReq((prev) => {
        const filtered = prev.filter((s) => s.position !== selectedPosition);
        return [...filtered, newSlot];
      });
    } else {
      setTeam2SlotsReq((prev) => {
        const filtered = prev.filter((s) => s.position !== selectedPosition);
        return [...filtered, newSlot];
      });
    }
    closeModal();
  };

  // Selected player object in modal
  const selectedModalPlayer = useMemo(() => {
    return allPlayers.find((p) => p.player_id === modalPlayerId) || null;
  }, [allPlayers, modalPlayerId]);

  // Filtered players list in modal
  const filteredModalPlayers = useMemo(() => {
    if (!playerSearch.trim()) return allPlayers.slice(0, 10);
    const q = cleanStr(playerSearch);
    return allPlayers
      .filter((p) => cleanStr(p.player_name).includes(q) || cleanStr(p.team_abbreviation).includes(q))
      .slice(0, 15);
  }, [allPlayers, playerSearch]);

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
      />

      <div className="">
        {/* ========================================================================= */}
        {/* HERO SECTION */}
        {/* ========================================================================= */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-12 lg:py-14 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center text-center space-y-4">
              
              {/* Badge Pill */}
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-1 text-caption font-black text-accent shadow-soft">
                <Icon name="players" className="h-3.5 w-3.5 text-accent" />
                <span>{isEs ? "ARMADOR 5 VS 5 • EQUIPOS FANTASÍA & SIMULADOR" : "5 VS 5 LINEUP ARENA • FANTASY TEAMS & SIMULATOR"}</span>
              </div>

              {/* Title */}
              <PageHeader icon="lineup" title={t("page_lineup_title")} description={t("page_lineup_subtitle")} />
{/* Preset Teams Bar */}
              <div className="pt-2 w-full max-w-5xl">
                <div className="flex items-center justify-center gap-1.5 text-caption font-mono font-bold uppercase tracking-wider text-text-secondary mb-2">
                  <Icon name="champion" className="h-3.5 w-3.5 text-warning" />
                  <span>{isEs ? "Cargar Quintetos Históricos:" : "Load Classic Preset Lineups:"}</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {presets.map((preset) => (
                    <div key={preset.id} className="inline-flex rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 p-1 shadow-soft">
                      <span className="px-2 py-1 text-caption font-black text-text-primary self-center">
                        {preset.name}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => loadPresetIntoTeam(preset, 1)}
                          className="min-h-11 rounded-[var(--radius-md)] bg-accent/10 hover:bg-accent hover:text-text-inverse px-2.5 py-1.5 text-caption font-black text-accent transition cursor-pointer"
                          title={isEs ? "Cargar en Equipo 1" : "Load in Team 1"}
                        >
                          {t("lineup_t1_short")}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadPresetIntoTeam(preset, 2)}
                          className="min-h-11 rounded-[var(--radius-md)] bg-info/10 hover:bg-info hover:text-text-inverse px-2.5 py-1.5 text-caption font-black text-info transition cursor-pointer"
                          title={isEs ? "Cargar en Equipo 2" : "Load in Team 2"}
                        >
                          {t("lineup_t2_short")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* MAIN COURT & TEAM INTERACTION SECTION */}
        {/* ========================================================================= */}
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          
          {/* Team Headers & Names */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Team 1 Control */}
            <div className="rounded-[var(--radius-card)] border border-accent/30 bg-surface-1 p-4 shadow-soft flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="h-3.5 w-3.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  aria-label={t("lineup_team1_name_aria")}
                  value={team1Name}
                  onChange={(e) => setTeam1Name(e.target.value)}
                  className="w-full min-h-11 font-black text-base sm:text-heading text-text-primary border-b border-transparent hover:border-accent/30 focus:border-accent/50 bg-transparent rounded-[var(--radius-xs)] px-1"
                />
              </div>
              <button
                type="button"
                onClick={() => setTeam1SlotsReq([])}
                aria-label={t("lineup_clear_team1")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-md)] bg-surface-2 hover:bg-danger/10 hover:text-danger p-2 text-caption font-bold text-text-secondary transition cursor-pointer shrink-0"
                title={t("lineup_clear_team1")}
              >
                <Icon name="reset" className="h-4 w-4" />
              </button>
            </div>

            {/* Team 2 Control */}
            <div className="rounded-[var(--radius-card)] border border-info/30 bg-surface-1 p-4 shadow-soft flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="h-3.5 w-3.5 rounded-full bg-info shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  aria-label={t("lineup_team2_name_aria")}
                  value={team2Name}
                  onChange={(e) => setTeam2Name(e.target.value)}
                  className="w-full min-h-11 font-black text-base sm:text-heading text-text-primary border-b border-transparent hover:border-info/30 focus:border-info/50 bg-transparent rounded-[var(--radius-xs)] px-1"
                />
              </div>
              <button
                type="button"
                onClick={() => setTeam2SlotsReq([])}
                aria-label={t("lineup_clear_team2")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-md)] bg-surface-2 hover:bg-danger/10 hover:text-danger p-2 text-caption font-bold text-text-secondary transition cursor-pointer shrink-0"
                title={t("lineup_clear_team2")}
              >
                <Icon name="reset" className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* HORIZONTAL FULL COURT COMPONENT */}
          <HorizontalCourt
            team1Slots={team1Eval?.slots || []}
            team2Slots={team2Eval?.slots || []}
            team1Name={team1Name}
            team2Name={team2Name}
            onSlotClick={handleSlotClick}
            onRemovePlayer={handleRemovePlayer}
            language={language}
          />

          {/* SIMULATION ACTION BUTTON */}
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={handleSimulateGame}
              disabled={simulating || (team1Eval?.slots.length || 0) < 1 || (team2Eval?.slots.length || 0) < 1}
              className={`flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] px-8 py-4 text-body font-black uppercase tracking-wider shadow-raised transition transform hover:scale-105 active:scale-95 ${
                simulating || (team1Eval?.slots.length || 0) < 1 || (team2Eval?.slots.length || 0) < 1
                  ? "bg-surface-3 text-text-muted cursor-not-allowed"
                  : "bg-gradient-to-r from-accent to-warning text-text-inverse hover:from-accent hover:to-warning cursor-pointer"
              }`}
            >
              {simulating ? (
                <>
                  <Icon name="versus" className="h-6 w-6 animate-spin" />
                  <span>{isEs ? "Simulando 48 Minutos..." : "Simulating 48 Minutes..."}</span>
                </>
              ) : (
                <>
                  <Icon name="play" className="h-6 w-6 fill-current" />
                  <span>{isEs ? "Simular Partido 5 vs 5" : "Simulate 5 vs 5 Game"}</span>
                </>
              )}
            </button>
          </div>

          {/* ========================================================================= */}
          {/* ANALYSIS & SIMULATION TABS */}
          {/* ========================================================================= */}
          <div
            role="tablist"
            aria-label={t("lineup_tabs_aria")}
            className="flex flex-wrap items-center justify-center gap-2 pt-4"
          >
            <button
              type="button"
              role="tab"
              id={`${tabsId}-tab-chemistry`}
              aria-selected={activeTab === "chemistry"}
              aria-controls={`${tabsId}-panel-chemistry`}
              onClick={() => setActiveTab("chemistry")}
              className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                activeTab === "chemistry"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
              }`}
            >
              <Icon name="metric" className="h-4 w-4" />
              {isEs ? "Química, Spacing & Ratings" : "Lineup Chemistry & Ratings"}
            </button>

            <button
              type="button"
              role="tab"
              id={`${tabsId}-tab-simulation`}
              aria-selected={activeTab === "simulation"}
              aria-controls={`${tabsId}-panel-simulation`}
              onClick={() => setActiveTab("simulation")}
              className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                activeTab === "simulation"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
              }`}
            >
              <Icon name="versus" className="h-4 w-4" />
              {isEs ? "Resultado de Partido 5v5" : "5v5 Game Result"}
            </button>

            <button
              type="button"
              role="tab"
              id={`${tabsId}-tab-boxscore`}
              aria-selected={activeTab === "boxscore"}
              aria-controls={`${tabsId}-panel-boxscore`}
              onClick={() => setActiveTab("boxscore")}
              className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] px-5 py-2.5 text-caption font-black transition cursor-pointer ${
                activeTab === "boxscore"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "bg-surface-1 border border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary"
              }`}
            >
              <Icon name="barChart" className="h-4 w-4" />
              {isEs ? "Box Score Proyectado Completo" : "Simulated Full Box Score"}
            </button>
          </div>

          {/* ========================================================================= */}
          {/* TAB 1: CHEMISTRY & LINEUP RATINGS */}
          {/* ========================================================================= */}
          {activeTab === "chemistry" && team1Eval && team2Eval && (
            <div
              role="tabpanel"
              id={`${tabsId}-panel-chemistry`}
              aria-labelledby={`${tabsId}-tab-chemistry`}
              className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6"
            >
              <div className="border-b border-border-subtle pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-heading font-extrabold text-text-primary flex items-center gap-2">
                    <Icon name="metric" className="h-5 w-5 text-accent" />
                    {isEs ? "Evaluación Comparativa de Quintetos" : "Head-to-Head Lineup Ratings & Chemistry"}
                  </h3>
                  <p className="text-caption text-text-secondary mt-0.5">
                    {isEs
                      ? "Proyección estadística de eficiencia ofensiva, solidez defensiva y compatibilidad de arquetipos."
                      : "Projected offensive efficiency, defensive solidity, and archetype synergy."}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-caption font-mono font-black">
                  <span className="flex items-center gap-1.5 text-accent">
                    <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-accent" />
                    {team1Name}
                  </span>
                  <span className="flex items-center gap-1.5 text-info">
                    <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-info" />
                    {team2Name}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* ORTG */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4">
                  <span className="text-caption font-mono font-bold uppercase text-text-muted block mb-1">
                    Offensive Rating (ORTG)
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-heading font-black text-accent">{team1Eval.metrics.ortg}</span>
                    <span className="text-caption font-mono text-text-muted">vs</span>
                    <span className="text-heading font-black text-info">{team2Eval.metrics.ortg}</span>
                  </div>
                </div>

                {/* DRTG */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4">
                  <span className="text-caption font-mono font-bold uppercase text-text-muted block mb-1">
                    Defensive Rating (DRTG)
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-heading font-black text-accent">{team1Eval.metrics.drtg}</span>
                    <span className="text-caption font-mono text-text-muted">vs</span>
                    <span className="text-heading font-black text-info">{team2Eval.metrics.drtg}</span>
                  </div>
                </div>

                {/* Spacing */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4">
                  <span className="text-caption font-mono font-bold uppercase text-text-muted block mb-1">
                    {isEs ? "Espaciado Ofensivo (0-100)" : "Floor Spacing (0-100)"}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-heading font-black text-accent">{team1Eval.metrics.spacing_score}</span>
                    <span className="text-caption font-mono text-text-muted">vs</span>
                    <span className="text-heading font-black text-info">{team2Eval.metrics.spacing_score}</span>
                  </div>
                </div>

                {/* Chemistry */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4">
                  <span className="text-caption font-mono font-bold uppercase text-text-muted block mb-1">
                    {isEs ? "Química & Sinergia (0-100)" : "Synergy & Chemistry (0-100)"}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-heading font-black text-accent">{team1Eval.metrics.chemistry_score}</span>
                    <span className="text-caption font-mono text-text-muted">vs</span>
                    <span className="text-heading font-black text-info">{team2Eval.metrics.chemistry_score}</span>
                  </div>
                </div>
              </div>

              {/* Strengths & Weaknesses comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                {/* Team 1 Notes */}
                <div className="rounded-[var(--radius-card)] border border-accent/30 bg-accent/10 p-5 shadow-soft space-y-3">
                  <h4 className="font-mono text-caption font-black text-accent uppercase tracking-wider flex items-center gap-2">
                    <Icon name="hot" className="h-4 w-4 text-accent" />
                    {team1Name} — {isEs ? "Diagnóstico Táctico" : "Tactical Diagnosis"}
                  </h4>
                  <ul className="space-y-1.5 text-caption font-semibold text-text-primary">
                    {(isEs ? team1Eval.metrics.synergy_strengths_es : team1Eval.metrics.synergy_strengths_en).map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Icon name="statusOk" className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                    {(isEs ? team1Eval.metrics.synergy_weaknesses_es : team1Eval.metrics.synergy_weaknesses_en).map((w, i) => (
                      <li key={i} className="flex items-start gap-2 text-warning">
                        <Icon name="statusWarn" className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Team 2 Notes */}
                <div className="rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-5 shadow-soft space-y-3">
                  <h4 className="font-mono text-caption font-black text-info uppercase tracking-wider flex items-center gap-2">
                    <Icon name="hot" className="h-4 w-4 text-info" />
                    {team2Name} — {isEs ? "Diagnóstico Táctico" : "Tactical Diagnosis"}
                  </h4>
                  <ul className="space-y-1.5 text-caption font-semibold text-text-primary">
                    {(isEs ? team2Eval.metrics.synergy_strengths_es : team2Eval.metrics.synergy_strengths_en).map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Icon name="statusOk" className="h-4 w-4 text-info shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                    {(isEs ? team2Eval.metrics.synergy_weaknesses_es : team2Eval.metrics.synergy_weaknesses_en).map((w, i) => (
                      <li key={i} className="flex items-start gap-2 text-warning">
                        <Icon name="statusWarn" className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: SIMULATION RESULTS */}
          {/* ========================================================================= */}
          {activeTab === "simulation" && (
            <div
              role="tabpanel"
              id={`${tabsId}-panel-simulation`}
              aria-labelledby={`${tabsId}-tab-simulation`}
              className="space-y-6"
            >
              {simulation ? (
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6">
                  {/* Scoreboard Billboard */}
                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-gradient-to-r from-accent/10 via-surface-2 to-info/10 p-6 text-center shadow-soft">
                    <span className="text-caption font-mono font-black uppercase tracking-widest text-text-muted block mb-2">
                      {isEs ? "MARCADOR FINAL PROYECTADO A 48 MINUTOS" : "PROJECTED FINAL 48-MINUTE SCORE"}
                    </span>
                    <div className="flex items-center justify-center gap-6 sm:gap-12">
                      <div className="text-right">
                        <span className="block font-sans text-body sm:text-heading font-black text-accent">{simulation.team1_name}</span>
                        <span className="font-mono text-display sm:text-6xl font-black text-accent">{simulation.team1_score}</span>
                      </div>
                      <span className="text-title font-mono text-text-muted">-</span>
                      <div className="text-left">
                        <span className="block font-sans text-body sm:text-heading font-black text-info">{simulation.team2_name}</span>
                        <span className="font-mono text-display sm:text-6xl font-black text-info">{simulation.team2_score}</span>
                      </div>
                    </div>

                    {/* Win Prob Bar (transform: scaleX only) */}
                    <div className="max-w-md mx-auto mt-4">
                      <div className="flex justify-between text-caption font-mono font-black mb-1">
                        <span className="text-accent">{simulation.team1_win_prob}%</span>
                        <span className="text-info">{simulation.team2_win_prob}%</span>
                      </div>
                      <div
                        role="img"
                        aria-label={t("lineup_win_prob_aria", {
                          t1: simulation.team1_name,
                          t1Prob: simulation.team1_win_prob,
                          t2: simulation.team2_name,
                          t2Prob: simulation.team2_win_prob,
                        })}
                        className="relative h-3 w-full rounded-full bg-info overflow-hidden border border-border-subtle"
                      >
                        <div
                          className="h-full w-full origin-left bg-accent transition-transform duration-500"
                          style={{
                            transform: `scaleX(${Math.min(100, Math.max(0, simulation.team1_win_prob)) / 100})`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quarter by Quarter Breakdown Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-center text-caption font-mono">
                      <thead>
                        <tr className="border-b border-border-subtle text-text-muted uppercase text-caption">
                          <th className="pb-2 text-left text-text-primary font-bold">{t("lineup_col_team")}</th>
                          <th className="pb-2">Q1</th>
                          <th className="pb-2">Q2</th>
                          <th className="pb-2">Q3</th>
                          <th className="pb-2">Q4</th>
                          <th className="pb-2 font-black text-text-primary">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        <tr>
                          <td className="py-2.5 text-left font-black text-accent">{simulation.team1_name}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t1[0]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t1[1]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t1[2]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t1[3]}</td>
                          <td className="py-2.5 font-black text-accent text-body">{simulation.team1_score}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 text-left font-black text-info">{simulation.team2_name}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t2[0]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t2[1]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t2[2]}</td>
                          <td className="py-2.5">{simulation.quarter_scores_t2[3]}</td>
                          <td className="py-2.5 font-black text-info text-body">{simulation.team2_score}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* 48-Minute Match Momentum Timeline Chart */}
                  {simulation.momentum_timeline && (
                    <div className="pt-2">
                      <MatchMomentumChart timeline={simulation.momentum_timeline} />
                    </div>
                  )}

                  {/* MVP Badge */}
                  <div className="rounded-[var(--radius-card)] border border-warning/30 bg-warning/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-soft">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[var(--radius-lg)] bg-warning text-text-inverse flex items-center justify-center shadow-soft">
                        <Icon name="champion" className="h-5 w-5 fill-current" />
                      </div>
                      <div>
                        <span className="text-caption font-mono font-bold uppercase text-warning block">
                          {t("lineup_mvp_badge")}
                        </span>
                        <span className="text-body font-black text-text-primary">{simulation.game_mvp_name}</span>
                      </div>
                    </div>
                    <span className="rounded-[var(--radius-lg)] border border-warning/30 bg-surface-1 px-3 py-1 font-mono text-caption font-black text-warning shadow-soft">
                      {simulation.game_mvp_stats}
                    </span>
                  </div>

                  {/* Tactical Summary */}
                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-5 text-caption sm:text-body text-text-primary leading-relaxed font-medium shadow-soft">
                    {isEs ? simulation.tactical_summary_es : simulation.tactical_summary_en}
                  </div>
                </div>
              ) : (
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-12 text-center text-text-secondary shadow-soft">
                  <Icon name="play" className="h-8 w-8 text-accent mx-auto mb-3" />
                  <p className="font-bold text-body">
                    {isEs
                      ? "Hacé clic en 'Simular Partido 5 vs 5' para proyectar el resultado del encuentro."
                      : "Click 'Simulate 5 vs 5 Game' above to generate the projected outcome."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: BOX SCORE SIMULADO COMPLETO */}
          {/* ========================================================================= */}
          {activeTab === "boxscore" && (
            <div
              role="tabpanel"
              id={`${tabsId}-panel-boxscore`}
              aria-labelledby={`${tabsId}-tab-boxscore`}
              className="space-y-6"
            >
              {simulation ? (
                <>
                  {/* Team 1 Box Score */}
                  <div className="rounded-[var(--radius-xl)] border border-accent/30 bg-surface-1 p-6 shadow-soft space-y-4">
                    <h4 className="font-black text-body text-accent flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-accent" aria-hidden="true" />
                      {simulation.team1_name} — Box Score
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-caption font-mono">
                        <thead>
                          <tr className="border-b border-border-subtle text-text-muted uppercase text-caption">
                            <th className="pb-2 text-left text-text-primary font-bold">{t("lineup_col_player")}</th>
                            <th className="pb-2">POS</th>
                            <th className="pb-2">MIN</th>
                            <th className="pb-2 font-black text-text-primary">PTS</th>
                            <th className="pb-2">REB</th>
                            <th className="pb-2">AST</th>
                            <th className="pb-2">ROB</th>
                            <th className="pb-2">TAP</th>
                            <th className="pb-2">TC</th>
                            <th className="pb-2">3PT</th>
                            <th className="pb-2">+/-</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {simulation.team1_boxscore.map((b) => (
                            <tr key={b.player_id} className="hover:bg-surface-2 transition">
                              <td className="py-2.5 text-left font-sans font-black text-text-primary">{b.player_name}</td>
                              <td className="py-2.5 font-bold text-accent">{b.position}</td>
                              <td className="py-2.5 text-text-secondary">{b.minutes}</td>
                              <td className="py-2.5 font-black text-accent text-body">{b.pts}</td>
                              <td className="py-2.5">{b.reb}</td>
                              <td className="py-2.5">{b.ast}</td>
                              <td className="py-2.5">{b.stl}</td>
                              <td className="py-2.5">{b.blk}</td>
                              <td className="py-2.5">{b.fgm}/{b.fga}</td>
                              <td className="py-2.5">{b.fg3m}/{b.fg3a}</td>
                              <td className={`py-2.5 font-bold ${b.plus_minus >= 0 ? "text-success" : "text-danger"}`}>
                                {b.plus_minus > 0 ? `+${b.plus_minus}` : b.plus_minus}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Team 2 Box Score */}
                  <div className="rounded-[var(--radius-xl)] border border-info/30 bg-surface-1 p-6 shadow-soft space-y-4">
                    <h4 className="font-black text-body text-info flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-info" aria-hidden="true" />
                      {simulation.team2_name} — Box Score
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-caption font-mono">
                        <thead>
                          <tr className="border-b border-border-subtle text-text-muted uppercase text-caption">
                            <th className="pb-2 text-left text-text-primary font-bold">{t("lineup_col_player")}</th>
                            <th className="pb-2">POS</th>
                            <th className="pb-2">MIN</th>
                            <th className="pb-2 font-black text-text-primary">PTS</th>
                            <th className="pb-2">REB</th>
                            <th className="pb-2">AST</th>
                            <th className="pb-2">ROB</th>
                            <th className="pb-2">TAP</th>
                            <th className="pb-2">TC</th>
                            <th className="pb-2">3PT</th>
                            <th className="pb-2">+/-</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {simulation.team2_boxscore.map((b) => (
                            <tr key={b.player_id} className="hover:bg-surface-2 transition">
                              <td className="py-2.5 text-left font-sans font-black text-text-primary">{b.player_name}</td>
                              <td className="py-2.5 font-bold text-info">{b.position}</td>
                              <td className="py-2.5 text-text-secondary">{b.minutes}</td>
                              <td className="py-2.5 font-black text-info text-body">{b.pts}</td>
                              <td className="py-2.5">{b.reb}</td>
                              <td className="py-2.5">{b.ast}</td>
                              <td className="py-2.5">{b.stl}</td>
                              <td className="py-2.5">{b.blk}</td>
                              <td className="py-2.5">{b.fgm}/{b.fga}</td>
                              <td className="py-2.5">{b.fg3m}/{b.fg3a}</td>
                              <td className={`py-2.5 font-bold ${b.plus_minus >= 0 ? "text-success" : "text-danger"}`}>
                                {b.plus_minus > 0 ? `+${b.plus_minus}` : b.plus_minus}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-12 text-center text-text-secondary shadow-soft">
                  <Icon name="play" className="h-8 w-8 text-accent mx-auto mb-3" />
                  <p className="font-bold text-body">
                    {isEs
                      ? "Ejecutá la simulación para visualizar el Box Score detallado con minutos y tiros anotados."
                      : "Run the simulation to inspect the projected Box Score with minutes and shot breakdowns."}
                  </p>
                </div>
              )}
            </div>
          )}

        </main>
      </div>

      {/* ========================================================================= */}
      {/* PLAYER PICKER MODAL */}
      {/* ========================================================================= */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface-3/85 p-4 backdrop-blur-xs animate-fadeIn"
          onClick={closeModal}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-raised space-y-4"
          >
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${selectedTeamSide === 1 ? "bg-accent" : "bg-info"}`} aria-hidden="true" />
                <h3 id={modalTitleId} className="text-heading font-black text-text-primary">
                  {isEs ? `Asignar ${selectedPosition} en ${selectedTeamSide === 1 ? team1Name : team2Name}` : `Assign ${selectedPosition} to ${selectedTeamSide === 1 ? team1Name : team2Name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t("common_close")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary transition cursor-pointer"
              >
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <label htmlFor={modalSearchId} className="sr-only">
                {t("lineup_search_player_aria")}
              </label>
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-text-muted" />
              <input
                id={modalSearchId}
                type="search"
                aria-label={t("lineup_search_player_aria")}
                placeholder={isEs ? "Buscar jugador por nombre o franquicia..." : "Search player by name or team..."}
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                className="w-full min-h-11 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 py-2.5 pl-10 pr-4 text-base sm:text-caption font-bold text-text-primary placeholder:text-text-muted focus:border-accent/50 focus:bg-surface-1"
                autoFocus
              />
            </div>

            {/* Players List Grid */}
            <ul
              role="listbox"
              tabIndex={0}
              aria-label={t("lineup_player_list_aria")}
              className="max-h-60 overflow-y-auto space-y-1.5 pr-1"
            >
              {filteredModalPlayers.map((p) => {
                const isSelected = p.player_id === modalPlayerId;
                return (
                  <li key={p.player_id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setModalPlayerId(p.player_id);
                        setModalSeasonId(p.best_season_id);
                      }}
                      className={`flex w-full min-h-11 items-center justify-between rounded-[var(--radius-lg)] px-3.5 py-2 cursor-pointer text-left text-caption transition ${
                        isSelected
                          ? "bg-accent text-text-inverse font-black"
                          : "bg-surface-2 hover:bg-surface-3 text-text-primary font-bold"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-caption font-mono px-1.5 py-0.5 rounded-[var(--radius-xs)] ${
                            isSelected
                              ? "bg-text-inverse/15 text-text-inverse"
                              : "bg-surface-3 text-text-primary"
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

            {/* Season Picker for Selected Player */}
            {selectedModalPlayer && (
              <div className="pt-2 border-t border-border-subtle">
                <label
                  htmlFor={modalSeasonSelectId}
                  className="block text-caption font-mono font-bold uppercase text-text-secondary mb-1"
                >
                  {isEs ? "Temporada a Utilizar:" : "Season to Use:"}
                </label>
                <select
                  id={modalSeasonSelectId}
                  value={modalSeasonId || selectedModalPlayer.best_season_id}
                  onChange={(e) => setModalSeasonId(Number(e.target.value))}
                  className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-2 text-base sm:text-caption font-bold text-text-primary focus:border-accent/50"
                >
                  {selectedModalPlayer.seasons.map((s) => (
                    <option key={s.season_id} value={s.season_id}>
                      {s.season_label} ({s.team_abbreviation}) — {s.pts_pg} PPG, {s.reb_pg} RPG, {s.ast_pg} APG
                      {s.is_best_season ? ` ${t("versus_peak_tag")}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={closeModal}
                className="min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-4 py-2 text-caption font-bold text-text-secondary hover:bg-surface-2 cursor-pointer"
              >
                {t("common_cancel")}
              </button>
              <button
                type="button"
                onClick={handleSaveModalSlot}
                disabled={!modalPlayerId}
                className="min-h-11 rounded-[var(--radius-lg)] bg-accent px-5 py-2 text-caption font-black text-text-inverse shadow-soft hover:bg-accent disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                {isEs ? "Confirmar Jugador" : "Confirm Player"}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
