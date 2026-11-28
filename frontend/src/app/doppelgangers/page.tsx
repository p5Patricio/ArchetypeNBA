"use client";

import React, { useState, useEffect } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Icon } from "@/components/icons/registry";
import Link from "next/link";
import { API_BASE } from "@/lib/api";

interface DoppelgangerMatch {
  similar_player_id: number;
  player_name: string;
  headshot_url: string;
  season_label: string;
  age_in_season?: number;
  similarity_pct: number;
  archetype_name_es: string;
  archetype_name_en: string;
  archetype_color: string;
  shared_traits_es: string[];
  shared_traits_en: string[];
  key_comparison_stats: Record<string, { target: number; comp: number }>;
}

interface DoppelgangerData {
  target_player_id: number;
  target_player_name: string;
  target_season_label: string;
  target_position: string;
  matches: DoppelgangerMatch[];
  scouting_takeaway_es: string;
  scouting_takeaway_en: string;
}

const POPULAR_PLAYERS = [
  "Stephen Curry",
  "Nikola Jokic",
  "LeBron James",
  "Luka Doncic",
  "Victor Wembanyama",
  "Michael Jordan",
  "Kobe Bryant",
  "Giannis Antetokounmpo",
];

import { PageHeader } from "@/components/PageHeader";
import { DataState } from "@/components/DataState";
export default function DoppelgangersPage() {
  const { language, t } = usePreferences();
  const [searchQuery, setSearchQuery] = useState("Stephen Curry");
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState("Stephen Curry");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DoppelgangerData | null>(null);
  const [playerList, setPlayerList] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // Fetch all players for autocomplete
  useEffect(() => {
    fetch(`${API_BASE}/players`)
      .then((res) => res.json())
      .then((names: string[]) => setPlayerList(names))
      .catch(() => {});
  }, []);

  // Filter autocomplete suggestions
  useEffect(() => {
    if (searchQuery.trim().length > 1) {
      const q = searchQuery.toLowerCase();
      setSuggestions(playerList.filter((n) => n.toLowerCase().includes(q)).slice(0, 6));
    } else {
      setSuggestions([]);
    }
  }, [searchQuery, playerList]);

  // Fetch doppelgangers when selectedPlayer changes
  useEffect(() => {
    if (!selectedPlayer) return;
    setLoading(true);
    setError(null);

    fetch(`${API_BASE}/doppelgangers?player_id_or_name=${encodeURIComponent(selectedPlayer)}&top_k=6`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to calculate historical doppelgängers");
        return res.json();
      })
      .then((resData: DoppelgangerData) => {
        setData(resData);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [selectedPlayer]);

  return (
    <div className="min-h-screen bg-surface-2 text-text-primary pb-20">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-caption font-bold text-text-secondary hover:text-text-primary transition-colors uppercase tracking-wider"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("nav_scouting_hub")}
        </Link>

        {/* Header Title Section */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border-subtle pb-6">
          <PageHeader icon="doppelgangers" title={t("page_doppelgangers_title")} description={t("page_doppelgangers_subtitle")} />
        </div>

        {/* Search & Quick Preset Chips */}
        <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-5 shadow-soft space-y-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted">
              <Icon name="search" className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && suggestions.length > 0) {
                  setSelectedPlayer(suggestions[0]);
                  setSearchQuery(suggestions[0]);
                  setSuggestions([]);
                }
              }}
              placeholder={
                language === "es"
                  ? "Buscar jugador para emparejar clones (ej. Stephen Curry, LeBron James, Nikola Jokic)..."
                  : "Search player to find historical clones (e.g. Stephen Curry, LeBron James, Nikola Jokic)..."
              }
              className="w-full pl-11 pr-4 py-3 bg-surface-2 border border-border-subtle rounded-[var(--radius-card)] text-text-primary text-body placeholder-text-muted focus:outline-none focus:border-accent/30 focus:bg-surface-1 focus:ring-2 focus:ring-accent/50 transition"
            />

            {/* Autocomplete Dropdown */}
            {suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-surface-1 border border-border-subtle rounded-[var(--radius-card)] overflow-hidden z-50 shadow-raised divide-y divide-border-subtle">
                {suggestions.map((name, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setSelectedPlayer(name);
                      setSearchQuery(name);
                      setSuggestions([]);
                    }}
                    className="w-full px-5 py-3 text-left text-caption font-semibold text-text-primary hover:bg-accent/10 hover:text-accent flex items-center justify-between transition"
                  >
                    <span>{name}</span>
                    <span className="text-[10px] text-accent font-mono font-bold">Seleccionar →</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-caption font-bold uppercase text-text-muted mr-1">
              {language === "es" ? "Explorar Casos Rápidos:" : "Quick Cases:"}
            </span>
            {POPULAR_PLAYERS.map((p) => (
              <button
                key={p}
                onClick={() => {
                  setSelectedPlayer(p);
                  setSearchQuery(p);
                }}
                className={`px-3 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-all ${
                  selectedPlayer === p
                    ? "bg-accent text-text-inverse shadow-soft"
                    : "bg-surface-2 text-text-primary hover:bg-surface-3 border border-border-subtle"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 space-y-3">
            <div className="w-9 h-9 border-3 border-accent/30 border-t-transparent rounded-full animate-spin" />
            <p className="text-caption font-bold text-text-secondary font-mono">
              {language === "es" ? "Calculando vectores de similitud de coseno..." : "Computing multi-dimensional cosine vectors..."}
            </p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="p-4 bg-danger/10 border border-danger/30 rounded-[var(--radius-card)] text-danger text-caption font-semibold">
            {error}
          </div>
        )}

        {/* Match Results */}
        {!loading && !error && data && (!data.matches || data.matches.length === 0) && (
          <DataState variant="empty" />
        )}
        {!loading && data && data.matches && (
          <div className="space-y-6">
            {/* Target Player Card Header */}
            <div className="bg-surface-1 border border-accent/30 rounded-[var(--radius-xl)] p-6 sm:p-7 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-card)] bg-accent/10 border border-accent/30 font-mono text-title font-black text-accent">
                  🧬
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-accent tracking-wider">
                    {language === "es" ? "Jugador Analizado" : "Target Analyzed Player"}
                  </div>
                  <h2 className="text-title font-black text-text-primary">{data.target_player_name}</h2>
                  <p className="text-caption font-medium text-text-secondary mt-0.5">
                    {data.target_season_label} • {data.target_position}
                  </p>
                </div>
              </div>

              <div className="bg-accent/10 border border-accent/30 rounded-[var(--radius-card)] p-4 max-w-md">
                <div className="text-[10px] uppercase font-bold text-accent tracking-wider flex items-center gap-1.5">
                  <Icon name="sparkle" className="h-3.5 w-3.5 text-accent" />
                  {language === "es" ? "Diagnóstico de Scouting" : "Scouting Takeaway"}
                </div>
                <p className="text-caption text-text-primary mt-1.5 leading-relaxed font-medium">
                  {language === "es" ? data.scouting_takeaway_es : data.scouting_takeaway_en}
                </p>
              </div>
            </div>

            {/* Top 6 Matches Grid */}
            <div className="space-y-4">
              <h3 className="text-body font-extrabold text-text-primary flex items-center justify-between">
                <span>{language === "es" ? "Clones Históricos de Mayor Coincidencia" : "Top Historical Matches"}</span>
                <span className="text-caption font-semibold text-text-secondary">
                  {data.matches.length} {language === "es" ? "resultados" : "results"}
                </span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.matches.map((m, idx) => {
                  const isTopMatch = idx === 0;
                  const traits = language === "es" ? (m.shared_traits_es || []) : (m.shared_traits_en || []);
                  const archetype = language === "es" ? m.archetype_name_es : m.archetype_name_en;

                  return (
                    <div
                      key={`${m.similar_player_id}-${m.season_label}`}
                      className={`rounded-[var(--radius-xl)] border bg-surface-1 p-6 shadow-soft flex flex-col justify-between transition-all duration-200 relative ${
                        isTopMatch
                          ? "border-accent/30 ring-2 ring-accent/50"
                          : "border-border-subtle hover:border-border-subtle hover:shadow-soft"
                      }`}
                    >
                      {isTopMatch && (
                        <div className="absolute top-0 right-0 bg-accent text-text-inverse text-[9px] font-black uppercase px-3 py-1 rounded-bl-xl tracking-wider">
                          ★ TOP MATCH
                        </div>
                      )}

                      <div>
                        {/* Header: Avatar, Name and Match % */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <PlayerAvatar
                              headshotUrl={m.headshot_url}
                              playerName={m.player_name}
                              size={48}
                              className="ring-2 ring-border-subtle shadow-soft"
                            />
                            <div>
                              <span className="text-[10px] font-mono font-bold text-text-muted">#{idx + 1} CLONE</span>
                              <h4 className="text-body font-black text-text-primary leading-tight">{m.player_name}</h4>
                              <div className="text-caption text-text-secondary font-medium">
                                {m.season_label} {m.age_in_season ? `• ${m.age_in_season} ${language === "es" ? "años" : "yrs"}` : ""}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-full text-caption font-black font-mono shrink-0 ${
                              m.similarity_pct >= 95
                                ? "bg-success/10 text-success border border-success/30"
                                : "bg-accent/10 text-accent border border-accent/30"
                            }`}
                          >
                            {m.similarity_pct.toFixed(1)}%
                          </span>
                        </div>

                        {/* Archetype Pill */}
                        <div className="mt-3.5">
                          <span className="inline-block px-2.5 py-0.5 rounded-[var(--radius-md)] text-[11px] font-bold bg-accent/10 text-accent border border-accent/30">
                            {archetype}
                          </span>
                        </div>

                        {/* Matching Tactical Traits */}
                        <div className="mt-3.5 space-y-1.5">
                          <div className="text-[10px] uppercase font-bold text-text-muted tracking-wider">
                            {language === "es" ? "Rasgos Compartidos:" : "Shared Traits:"}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {traits.map((trait, tIdx) => (
                              <span
                                key={tIdx}
                                className="text-[11px] bg-surface-2 text-text-primary px-2 py-0.5 rounded-[var(--radius-sm)] border border-border-subtle font-medium"
                              >
                                ✓ {trait}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Stat Comparisons */}
                      {m.key_comparison_stats && (
                        <div className="mt-5 pt-3 border-t border-border-subtle grid grid-cols-3 gap-1.5 text-center text-[10px] font-mono">
                          {Object.entries(m.key_comparison_stats).slice(0, 3).map(([k, vals], sIdx) => (
                            <div key={sIdx} className="bg-surface-2 p-1.5 rounded-[var(--radius-lg)] border border-border-subtle">
                              <div className="text-text-muted uppercase font-bold text-[9px]">{k}</div>
                              <div className="text-text-primary font-black">{vals.comp} <span className="text-text-muted font-normal">vs {vals.target}</span></div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
