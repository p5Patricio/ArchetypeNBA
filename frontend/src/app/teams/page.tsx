"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamLogo } from "@/components/TeamLogo";
import { getTeams, getPlayers, type Team, type PlayerListItem } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";
import { PageHeader } from "@/components/PageHeader";

export default function TeamsPage() {
  const { t, seasonId, seasonLabel } = usePreferences();
  const searchId = useId();
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [roster, setRoster] = useState<PlayerListItem[]>([]);
  const [conference, setConference] = useState<"ALL" | "East" | "West">("ALL");
  const [searchTeam, setSearchTeam] = useState<string>("");
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  useEffect(() => {
    getTeams()
      .then((data) => {
        setTeams(data);
        if (data.length > 0) {
          // Default to Boston Celtics or first team
          const defaultTeam = data.find((team) => team.abbreviation === "BOS") || data[0];
          setSelectedTeam(defaultTeam);
        }
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (selectedTeam && seasonId) {
      getPlayers(selectedTeam.abbreviation, seasonId)
        .then((data) => setRoster(data))
        .catch(console.error);
    }
  }, [selectedTeam, seasonId]);

  const filteredTeams = teams.filter((team) => {
    if (conference !== "ALL" && team.conference !== conference) return false;
    if (!searchTeam.trim()) return true;
    const q = searchTeam.toLowerCase();
    return (
      team.full_name.toLowerCase().includes(q) ||
      team.city.toLowerCase().includes(q) ||
      team.abbreviation.toLowerCase().includes(q) ||
      team.division.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      {/* Navigation */}
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        seasonId={seasonId}
      />

      <div className="">
        {/* Main Content Area */}
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {/* Header with Conference Filter & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-6">
            <PageHeader
              icon="teams"
              title={t("page_teams_title")}
              description={t("page_teams_subtitle", { season: seasonLabel })}
            />

            <div className="flex flex-wrap items-center gap-3">
              {/* Team Search Input */}
              <form
                role="search"
                onSubmit={(e) => e.preventDefault()}
                className="relative flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-3 py-1 w-full sm:w-60 focus-within:border-[var(--focus-ring)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)] transition shadow-soft"
              >
                <label htmlFor={searchId} className="sr-only">
                  {t("teams_search_aria")}
                </label>
                <Icon name="search" className="h-4 w-4 text-text-muted mr-2 shrink-0" />
                <input
                  id={searchId}
                  type="search"
                  aria-label={t("teams_search_aria")}
                  value={searchTeam}
                  onChange={(e) => setSearchTeam(e.target.value)}
                  placeholder={t("teams_search_placeholder")}
                  className="w-full min-h-11 bg-transparent text-base sm:text-caption font-medium text-text-primary placeholder:text-text-muted rounded-[var(--radius-sm)]"
                />
              </form>

              {/* Conference Filter Group */}
              <div
                role="group"
                aria-label={t("teams_conf_filter_aria")}
                className="flex items-center gap-1 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 p-1 shadow-soft"
              >
                {(
                  [
                    { id: "ALL", label: t("conf_all") },
                    { id: "East", label: t("conf_east") },
                    { id: "West", label: t("conf_west") },
                  ] as const
                ).map((item) => {
                  const isActive = conference === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setConference(item.id)}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 py-2 text-caption font-bold transition cursor-pointer ${
                        isActive
                          ? "bg-accent text-text-inverse shadow-soft"
                          : "text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                      }`}
                    >
                      {isActive && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dual Layout: Teams Grid + Selected Team Roster */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Teams Grid (7 cols) — flows naturally with page scroll (no nested scroll trap) */}
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-caption font-bold uppercase tracking-wider text-text-secondary flex items-center justify-between">
                <span>{t("franchises_list_title", { count: filteredTeams.length })}</span>
                <span className="text-caption font-normal text-text-muted">{t("select_team_hint")}</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredTeams.map((tItem) => {
                  const isSelected = selectedTeam?.abbreviation === tItem.abbreviation;
                  return (
                    <button
                      key={tItem.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedTeam(tItem)}
                      className={`group min-h-11 rounded-[var(--radius-card)] border p-4 text-left transition-all shadow-soft flex items-center gap-3.5 cursor-pointer ${
                        isSelected
                          ? "border-accent bg-accent/10 ring-2 ring-accent/50"
                          : "border-border-subtle bg-surface-1 hover:border-border-strong hover:shadow-soft"
                      }`}
                    >
                      {/* Official Franchise Logo */}
                      <TeamLogo
                        teamId={tItem.id}
                        abbreviation={tItem.abbreviation}
                        teamName={tItem.full_name}
                        size={44}
                        className="p-1 rounded-[var(--radius-lg)] bg-surface-2 border border-border-subtle group-hover:scale-105 transition"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-caption font-bold text-text-muted uppercase tracking-wider truncate">
                            {tItem.city}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-accent px-1.5 py-0.5 text-caption font-bold text-text-inverse">
                                <Icon name="check" className="h-3 w-3" />
                                <span className="sr-only">{t("common_selected")}</span>
                              </span>
                            )}
                            <span className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface-2 px-1.5 py-0.5 font-mono text-caption font-extrabold text-text-primary">
                              {tItem.abbreviation}
                            </span>
                          </div>
                        </div>

                        <div className="text-body font-black text-text-primary truncate mt-0.5">
                          {tItem.full_name}
                        </div>

                        <div className="flex items-center gap-2 text-caption font-semibold text-text-secondary mt-1">
                          <span className="text-info">{tItem.conference}</span>
                          <span>•</span>
                          <span className="text-text-muted truncate">{tItem.division}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Roster & Tactical Breakdown (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {selectedTeam ? (
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft sticky top-24 space-y-5">
                  {/* Team Header with Official Logo & Badges */}
                  <div className="flex items-center justify-between border-b border-border-subtle pb-5">
                    <div className="flex items-center gap-4">
                      <TeamLogo
                        teamId={selectedTeam.id}
                        abbreviation={selectedTeam.abbreviation}
                        teamName={selectedTeam.full_name}
                        size={64}
                        className="p-1.5 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle shadow-soft"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-info/30 bg-info/10 px-2.5 py-0.5 text-caption font-bold text-info">
                            {selectedTeam.conference.toUpperCase()}
                          </span>
                          <span className="rounded-full border border-border-subtle bg-surface-2 px-2.5 py-0.5 text-caption font-bold text-text-secondary">
                            {selectedTeam.division}
                          </span>
                        </div>
                        <h2 className="text-heading font-black text-text-primary mt-1 leading-tight">
                          {selectedTeam.full_name}
                        </h2>
                        <span className="text-caption font-semibold text-text-secondary">
                          {t("roster_season_count", { season: seasonLabel, count: roster.length })}
                        </span>
                      </div>
                    </div>

                    <span className="text-title font-black text-text-muted font-mono hidden sm:inline">
                      {selectedTeam.abbreviation}
                    </span>
                  </div>

                  {/* Roster List — natural scroll on mobile, keyboard-scrollable sticky region on lg+ */}
                  <div
                    role="region"
                    tabIndex={0}
                    aria-label={t("teams_roster_aria", { team: selectedTeam.full_name })}
                    className="space-y-2 lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto pr-1"
                  >
                    {roster.length === 0 ? (
                      <div className="py-12 text-center text-caption text-text-muted font-medium">
                        {t("no_roster_data")}
                      </div>
                    ) : (
                      roster.map((p, idx) => (
                        <Link
                          key={`${p.player_id}-${idx}`}
                          href={`/player/${encodeURIComponent(p.player_name)}`}
                          className="group flex min-h-11 items-center justify-between rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-2.5 hover:border-accent/30 hover:bg-accent/10 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <PlayerAvatar
                              playerId={p.player_id}
                              playerName={p.player_name}
                              headshotUrl={p.headshot_url}
                              size={42}
                            />
                            <div className="min-w-0">
                              <div className="text-caption font-bold text-text-primary group-hover:text-accent transition truncate">
                                {p.player_name}
                              </div>
                              <div className="text-caption text-info font-semibold truncate">
                                {p.role_name || "NBA Player"}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-right shrink-0">
                            <div>
                              <div className="text-caption uppercase font-bold text-text-muted">PPG</div>
                              <div className="font-mono text-caption font-black text-text-primary">
                                {p.pts ? p.pts.toFixed(1) : 0}
                              </div>
                            </div>
                            <div>
                              <div className="text-caption uppercase font-bold text-text-muted">RPG</div>
                              <div className="font-mono text-caption font-black text-text-primary">
                                {p.reb ? p.reb.toFixed(1) : 0}
                              </div>
                            </div>
                            <div>
                              <div className="text-caption uppercase font-bold text-text-muted">APG</div>
                              <div className="font-mono text-caption font-black text-text-primary">
                                {p.ast ? p.ast.toFixed(1) : 0}
                              </div>
                            </div>
                            <Icon
                              name="arrowRight"
                              className="h-3.5 w-3.5 text-text-muted group-hover:text-accent transition-colors ml-1"
                            />
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-12 text-center text-caption text-text-secondary font-medium">
                  {t("select_team_prompt")}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
