"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { MatchupTrackingCard } from "@/components/MatchupTrackingCard";
import {
  fetchPlayerMatchups,
  searchPlayerMatchups,
  PlayerMatchupAnalysisResponse,
} from "@/lib/api";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";

const SUGGESTED_PLAYERS = [
  { name: "Luka Dončić", id: 1629029 },
  { name: "Stephen Curry", id: 201939 },
  { name: "Shai Gilgeous-Alexander", id: 1628983 },
  { name: "Giannis Antetokounmpo", id: 203507 },
];

import { PageHeader } from "@/components/PageHeader";
export default function MatchupsPage() {
  const { t } = usePreferences();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("Luka Doncic");
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(1629029);
  const [minPossessions, setMinPossessions] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [matchupData, setMatchupData] = useState<PlayerMatchupAnalysisResponse | null>(null);

  const loadData = async (playerIdOrName: number | string, minPoss: number) => {
    try {
      setLoading(true);
      setError(null);
      let res: PlayerMatchupAnalysisResponse;
      if (typeof playerIdOrName === "number") {
        res = await fetchPlayerMatchups(playerIdOrName, undefined, minPoss);
      } else {
        res = await searchPlayerMatchups(playerIdOrName, undefined, minPoss);
      }
      setMatchupData(res);
      setSelectedPlayerId(res.player_id);
    } catch (err: any) {
      console.error("Error loading matchups:", err);
      setError(
        err.message ||
          "No se pudieron cargar los matchups para este jugador. Intenta con otro nombre de la NBA."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(1629029, minPossessions);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    loadData(searchQuery.trim(), minPossessions);
  };

  const handleSelectSuggested = (player: { name: string; id: number }) => {
    setSearchQuery(player.name);
    setSelectedPlayerId(player.id);
    loadData(player.id, minPossessions);
  };

  const handleMinPossessionsChange = (newMin: number) => {
    setMinPossessions(newMin);
    if (selectedPlayerId) {
      loadData(selectedPlayerId, newMin);
    } else if (searchQuery.trim()) {
      loadData(searchQuery.trim(), newMin);
    }
  };

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      <div className="">
        {/* Clean Hero Section matching ArchetypeNBA */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-12 lg:py-16 shadow-soft">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center text-center space-y-4">
              {/* Status Pill Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-2 px-3.5 py-1 text-caption font-semibold text-text-primary shadow-soft">
                <Icon name="hot" className="w-3.5 h-3.5 text-accent" />
                <span>Scouting de Defensas Directas • 1 vs 1</span>
              </div>

              {/* Solid Clean Headline */}
              <PageHeader icon="matchups" title={t("page_matchups_title")} description={t("page_matchups_subtitle")} />
{/* Clean Live Search Input (ArchetypeNBA Signature) */}
              <form onSubmit={handleSearchSubmit} className="w-full max-w-xl pt-2">
                <div className="relative flex items-center rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-2 p-1.5 shadow-soft transition focus-within:border-accent/30 focus-within:bg-surface-1 focus-within:ring-4 focus-within:ring-accent/50">
                  <Icon name="search" className="ml-3 h-5 w-5 text-accent shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar jugador (ej. Luka Doncic, Stephen Curry, Shai...)"
                    className="w-full bg-transparent px-3 py-2 text-body font-medium text-text-primary placeholder:text-text-muted outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-[var(--radius-lg)] bg-accent hover:bg-accent text-text-inverse px-5 py-2 text-caption font-bold transition shadow-soft shrink-0"
                  >
                    Buscar
                  </button>
                </div>
              </form>

              {/* Quick Player Suggestions */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="text-caption font-medium text-text-muted">Populares:</span>
                {SUGGESTED_PLAYERS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectSuggested(p)}
                    className={`px-3 py-1 rounded-[var(--radius-lg)] text-caption font-semibold border transition shadow-soft ${
                      selectedPlayerId === p.id
                        ? "bg-surface-3 text-text-primary border-transparent"
                        : "bg-surface-1 text-text-primary border-border-subtle hover:border-accent/30 hover:text-accent"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Content Area */}
        <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
          {loading ? (
            <div className="p-12 rounded-[var(--radius-xl)] bg-surface-1 border border-border-subtle text-center space-y-4 shadow-soft">
              <div className="w-10 h-10 border-3 border-accent/30 border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="text-body font-bold text-text-primary">
                Analizando matchups y calculando diferenciales por 75 posesiones...
              </div>
              <p className="text-caption text-text-muted">
                Si es la primera consulta para este jugador, estamos extrayendo su tracking oficial de la NBA.
              </p>
            </div>
          ) : error ? (
            <div className="p-8 rounded-[var(--radius-xl)] bg-surface-1 border border-border-subtle text-center space-y-3 shadow-soft">
              <Icon name="matchups" className="w-10 h-10 text-accent mx-auto" />
              <h3 className="text-body font-bold text-text-primary">
                No se pudo obtener el análisis
              </h3>
              <p className="text-caption text-text-secondary max-w-md mx-auto">
                {error}
              </p>
              <button
                onClick={() => loadData(1629029, minPossessions)}
                className="mt-2 px-4 py-2 bg-accent hover:bg-accent text-text-inverse text-caption font-bold rounded-[var(--radius-lg)] transition shadow-soft"
              >
                Volver a Luka Dončić
              </button>
            </div>
          ) : matchupData ? (
            <MatchupTrackingCard
              data={matchupData}
              currentMinPossessions={minPossessions}
              onMinPossessionsChange={handleMinPossessionsChange}
            />
          ) : null}

          {/* Clean Methodology Card */}
          <div className="p-6 sm:p-8 rounded-[var(--radius-xl)] bg-surface-1 border border-border-subtle shadow-soft">
            <h3 className="text-body font-black uppercase tracking-wider text-text-primary mb-4 flex items-center gap-2">
              <Icon name="info" className="w-4 h-4 text-accent" />
              Metodología Analítica de Matchups 1v1
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-caption text-text-secondary leading-relaxed">
              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h4 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="metric" className="w-4 h-4 text-accent" />
                  Ritmo: 75 Posesiones
                </h4>
                Neutraliza el ritmo de juego por equipo. Permite comparar defensas con volumen parejo, equivalente a la participación en un partido completo regular.
              </div>

              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h4 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="sparkle" className="w-4 h-4 text-accent" />
                  True Shooting % (TS%)
                </h4>
                Pondera el valor real del triple y de los tiros libres. Evidencia si el defensor realmente fuerza fallos o si simplemente concede pocos tiros.
                <div className="my-2 p-2 bg-surface-1 rounded-[var(--radius-md)] font-mono text-[11px] text-center border border-border-subtle text-text-primary">
                  PTS / [2 × (FGA + 0.44 × FTA)]
                </div>
              </div>

              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h4 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="goal" className="w-4 h-4 text-accent" />
                  Kryptonita vs. Switch
                </h4>
                Los diferenciales (<span className="font-mono font-bold">Δ</span>) contrastan frente al promedio del atacante. El sistema clasifica automáticamente quién lo frena y a quién ataca deliberadamente.
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
