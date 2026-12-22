"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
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
import { PageHeader } from "@/components/PageHeader";

const SUGGESTED_PLAYERS = [
  { name: "Luka Dončić", id: 1629029 },
  { name: "Stephen Curry", id: 201939 },
  { name: "Shai Gilgeous-Alexander", id: 1628983 },
  { name: "Giannis Antetokounmpo", id: 203507 },
];

export default function MatchupsPage() {
  const { t } = usePreferences();
  const searchId = useId();
  const lastRequestRef = useRef<{ target: number | string; minPoss: number }>({
    target: 1629029,
    minPoss: 10,
  });

  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("Luka Doncic");
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(1629029);
  const [minPossessions, setMinPossessions] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [matchupData, setMatchupData] = useState<PlayerMatchupAnalysisResponse | null>(null);

  const loadData = useCallback(
    async (playerIdOrName: number | string, minPoss: number) => {
      lastRequestRef.current = { target: playerIdOrName, minPoss };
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
      } catch (err: unknown) {
        console.error("Error loading matchups:", err);
        setError(err instanceof Error && err.message ? err.message : t("matchups_error_fallback"));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    loadData(1629029, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const handleRetryLast = () => {
    const { target, minPoss } = lastRequestRef.current;
    loadData(target, minPoss);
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
                <span>{t("matchups_badge")}</span>
              </div>

              {/* Solid Clean Headline */}
              <PageHeader
                icon="matchups"
                title={t("page_matchups_title")}
                description={t("page_matchups_subtitle")}
              />

              {/* Live Search Input */}
              <form
                role="search"
                onSubmit={handleSearchSubmit}
                className="w-full max-w-xl pt-2"
              >
                <label htmlFor={searchId} className="sr-only">
                  {t("matchups_search_aria")}
                </label>
                <div className="relative flex items-center rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-2 p-1.5 shadow-soft transition focus-within:border-[var(--focus-ring)] focus-within:bg-surface-1 focus-within:ring-2 focus-within:ring-[var(--focus-ring)]">
                  <Icon name="search" className="ml-3 h-5 w-5 text-accent shrink-0" />
                  <input
                    id={searchId}
                    type="search"
                    aria-label={t("matchups_search_aria")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t("matchups_search_placeholder")}
                    className="w-full min-h-11 bg-transparent px-3 py-2 text-base sm:text-body font-medium text-text-primary placeholder:text-text-muted rounded-[var(--radius-md)]"
                  />
                  <button
                    type="submit"
                    className="min-h-11 rounded-[var(--radius-lg)] bg-accent hover:bg-accent text-text-inverse px-5 py-2 text-caption font-bold transition shadow-soft shrink-0 cursor-pointer"
                  >
                    {t("common_search")}
                  </button>
                </div>
              </form>

              {/* Quick Player Suggestions */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="text-caption font-medium text-text-muted">{t("matchups_popular")}</span>
                {SUGGESTED_PLAYERS.map((p) => {
                  const isActive = selectedPlayerId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSelectSuggested(p)}
                      className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-lg)] text-caption font-semibold border transition shadow-soft cursor-pointer ${
                        isActive
                          ? "bg-accent text-text-inverse border-accent"
                          : "bg-surface-1 text-text-primary border-border-subtle hover:border-accent/30 hover:text-accent"
                      }`}
                    >
                      {isActive && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                      <span>{p.name}</span>
                    </button>
                  );
                })}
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
                {t("matchups_loading_title")}
              </div>
              <p className="text-caption text-text-muted">
                {t("matchups_loading_desc")}
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="p-8 rounded-[var(--radius-xl)] bg-surface-1 border border-danger/30 text-center space-y-3 shadow-soft"
            >
              <Icon name="statusError" className="w-10 h-10 text-danger mx-auto" />
              <h2 className="text-body font-bold text-text-primary">
                {t("matchups_error_title")}
              </h2>
              <p className="text-caption text-text-secondary max-w-md mx-auto">
                {error}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRetryLast}
                  className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2 bg-accent text-text-inverse text-caption font-bold rounded-[var(--radius-lg)] transition shadow-soft cursor-pointer"
                >
                  <Icon name="refresh" className="h-4 w-4" />
                  <span>{t("page_retry")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("Luka Doncic");
                    loadData(1629029, minPossessions);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2 border border-border-subtle bg-surface-2 hover:bg-surface-3 text-text-primary text-caption font-bold rounded-[var(--radius-lg)] transition shadow-soft cursor-pointer"
                >
                  <span>{t("matchups_back_default")}</span>
                </button>
              </div>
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
            <h2 className="text-body font-black uppercase tracking-wider text-text-primary mb-4 flex items-center gap-2">
              <Icon name="info" className="w-4 h-4 text-accent" />
              {t("matchups_methodology_title")}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-caption text-text-secondary leading-relaxed">
              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h3 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="metric" className="w-4 h-4 text-accent" />
                  {t("matchups_method_pace_title")}
                </h3>
                {t("matchups_method_pace_desc")}
              </div>

              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h3 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="sparkle" className="w-4 h-4 text-accent" />
                  {t("matchups_method_ts_title")}
                </h3>
                {t("matchups_method_ts_desc")}
                <div className="my-2 p-2 bg-surface-1 rounded-[var(--radius-md)] font-mono text-caption text-center border border-border-subtle text-text-primary">
                  PTS / [2 × (FGA + 0.44 × FTA)]
                </div>
              </div>

              <div className="p-4 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle">
                <h3 className="font-extrabold text-text-primary text-body mb-1.5 flex items-center gap-1.5">
                  <Icon name="goal" className="w-4 h-4 text-accent" />
                  {t("matchups_method_krypt_title")}
                </h3>
                {t("matchups_method_krypt_desc")}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
