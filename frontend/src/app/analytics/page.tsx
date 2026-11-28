"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { getPlayers, checkHealth, type PlayerListItem } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

import { PageHeader } from "@/components/PageHeader";
import { DataState } from "@/components/DataState";
export default function Home() {
  const { t, seasonId, seasonLabel } = usePreferences();
  const [players, setPlayers] = useState<PlayerListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);
  const [dbConnected, setDbConnected] = useState<boolean>(true);

  useEffect(() => {
    checkHealth()
      .then((res) => {
        setDbConnected(Boolean(res.status === "ok" && res.db_connected));
      })
      .catch(() => setDbConnected(false));
  }, []);

  useEffect(() => {
    if (seasonId === null) return;
    // Preserve the existing season-switch loading feedback while satisfying the hooks lint rule.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    getPlayers(undefined, seasonId)
      .then((data) => {
        // Ensure strictly unique players by player_id
        const seen = new Set<number>();
        const uniqueList: PlayerListItem[] = [];
        for (const p of data) {
          if (!seen.has(p.player_id)) {
            seen.add(p.player_id);
            uniqueList.push(p);
          }
        }
        setPlayers(uniqueList);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [seasonId]);

  const filteredPlayers = players.filter(
    (p) =>
      p.player_name.toLowerCase().includes(search.toLowerCase()) ||
      (p.team_name && p.team_name.toLowerCase().includes(search.toLowerCase())) ||
      (p.team_abbreviation && p.team_abbreviation.toLowerCase().includes(search.toLowerCase())) ||
      (p.role_name && p.role_name.toLowerCase().includes(search.toLowerCase()))
  );

  const topScorers = [...players].sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 8);

  const archetypeClusters = [
    {
      id: 0,
      nameKey: "archetype_0_name" as const,
      descKey: "archetype_0_desc" as const,
      iconName: "star" as IconName,
      badgeColor: "bg-accent/10 text-accent border-accent/30",
      accent: "border-accent/30 hover:border-accent/30",
      examples: "Giannis Antetokounmpo, Bam Adebayo, Alperen Sengun, Domantas Sabonis",
    },
    {
      id: 1,
      nameKey: "archetype_1_name" as const,
      descKey: "archetype_1_desc" as const,
      iconName: "lock" as IconName,
      badgeColor: "bg-success/10 text-success border-success/30",
      accent: "border-success/30 hover:border-success/30",
      examples: "Alex Caruso, Jose Alvarado, Dyson Daniels, Marcus Smart, Lu Dort",
    },
    {
      id: 2,
      nameKey: "archetype_2_name" as const,
      descKey: "archetype_2_desc" as const,
      iconName: "defense" as IconName,
      badgeColor: "bg-info/10 text-info border-info/30",
      accent: "border-info/30 hover:border-info/30",
      examples: "Jarrett Allen, Rudy Gobert, Clint Capela, Deandre Ayton, Walker Kessler",
    },
    {
      id: 3,
      nameKey: "archetype_3_name" as const,
      descKey: "archetype_3_desc" as const,
      iconName: "layers" as IconName,
      badgeColor: "bg-surface-2 text-text-primary border-border-subtle",
      accent: "border-border-subtle hover:border-border-subtle",
      examples: "OG Anunoby, Santi Aldama, Harrison Barnes, Royce O'Neale, Jaden McDaniels",
    },
    {
      id: 4,
      nameKey: "archetype_4_name" as const,
      descKey: "archetype_4_desc" as const,
      iconName: "energy" as IconName,
      badgeColor: "bg-accent/10 text-accent border-accent/30",
      accent: "border-accent/30 hover:border-accent/30",
      examples: "Luka Dončić, Shai Gilgeous-Alexander, Jalen Brunson, Donovan Mitchell",
    },
    {
      id: 5,
      nameKey: "archetype_5_name" as const,
      descKey: "archetype_5_desc" as const,
      iconName: "goal" as IconName,
      badgeColor: "bg-info/10 text-info border-info/30",
      accent: "border-info/30 hover:border-info/30",
      examples: "Grayson Allen, Malik Beasley, Bogdan Bogdanović, Klay Thompson, Sam Hauser",
    },
    {
      id: 6,
      nameKey: "archetype_6_name" as const,
      descKey: "archetype_6_desc" as const,
      iconName: "guide" as IconName,
      badgeColor: "bg-warning/10 text-warning border-warning/30",
      accent: "border-warning/30 hover:border-warning/30",
      examples: "Mike Conley, Tyrese Haliburton, Chris Paul, Tyus Jones, Spencer Dinwiddie",
    },
  ];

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
        {/* Clean White Hero Section */}
        <section className="relative border-b border-border-subtle bg-surface-1 py-14 lg:py-20 shadow-soft">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center space-y-5">
            
            {/* Status Pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-2 px-3.5 py-1 text-caption font-semibold text-text-primary shadow-soft">
              <span className={`flex h-2 w-2 rounded-full ${dbConnected ? "bg-success" : "bg-warning"}`} />
              <span>
                {t("active_season")}: <strong className="text-text-primary">{seasonLabel}</strong>
              </span>
              <span className="text-text-muted">•</span>
              <span className="text-text-secondary font-medium">
                {dbConnected ? t("db_connected") : t("db_local")}
              </span>
            </div>

            {/* Solid Clean Headline */}
            <PageHeader icon="analytics" title={t("page_analytics_title")} description={t("page_analytics_subtitle")} />
{/* Live Search Input */}
            <div className="w-full max-w-xl pt-2">
              <div className="relative flex items-center rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-2 p-1.5 shadow-soft transition focus-within:border-accent/30 focus-within:bg-surface-1 focus-within:ring-4 focus-within:ring-accent/50">
                <Icon name="search" className="ml-3 h-5 w-5 text-accent shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("hero_search_placeholder")}
                  className="w-full bg-transparent px-3 py-2 text-body font-medium text-text-primary placeholder:text-text-muted outline-none"
                />
                <button
                  type="button"
                  onClick={() => setIsCommandOpen(true)}
                  className="hidden sm:flex items-center gap-1 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-2.5 py-1.5 text-caption font-semibold text-text-secondary shadow-soft hover:text-text-primary transition"
                >
                  <kbd className="font-mono text-[10px]">⌘K</kbd>
                </button>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-14">
        
        {/* Real Season Leaders / Search Grid */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-heading font-extrabold tracking-tight text-text-primary flex items-center gap-2">
                <Icon name="honors" className="h-5 w-5 text-accent" />
                {search
                  ? `${t("search_results_title")} (${filteredPlayers.length})`
                  : `${t("season_leaders_title")} ${seasonLabel}`}
              </h2>
              <p className="text-caption font-medium text-text-secondary mt-0.5">
                {t("season_leaders_desc", { season: seasonLabel })}
              </p>
            </div>
            <span className="self-start sm:self-auto rounded-[var(--radius-md)] border border-border-subtle bg-surface-1 px-2.5 py-1 text-caption font-mono font-semibold text-text-secondary shadow-soft">
              {t("players_loaded", { count: filteredPlayers.length })}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-32 rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 animate-pulse shadow-soft" />
              ))}
            </div>
          ) : filteredPlayers.length === 0 ? (
            <DataState variant="empty" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(search ? filteredPlayers.slice(0, 16) : topScorers).map((player, idx) => (
                <Link
                  key={`${player.player_id}-${idx}`}
                  href={`/player/${encodeURIComponent(player.player_name)}`}
                  className="group rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft hover:border-accent/30 hover:shadow-soft transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <PlayerAvatar
                        playerId={player.player_id}
                        playerName={player.player_name}
                        headshotUrl={player.headshot_url}
                        size={52}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-[var(--radius-xs)] bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold text-text-primary">
                            {player.team_abbreviation || player.team_name || "NBA"}
                          </span>
                        </div>
                        <h3 className="mt-1 text-body font-bold text-text-primary group-hover:text-accent transition truncate">
                          {player.player_name}
                        </h3>
                        <p className="text-[11px] font-medium text-info truncate mt-0.5">
                          {player.role_name || "NBA Player"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-2.5 text-caption">
                    <div className="text-left">
                      <span className="text-[10px] uppercase font-bold text-text-muted">{t("pts_label")}</span>
                      <div className="font-mono text-body font-extrabold text-text-primary">
                        {player.pts ? player.pts.toFixed(1) : 0}
                      </div>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-bold text-text-muted">{t("reb_label")}</span>
                      <div className="font-mono text-body font-extrabold text-text-primary">
                        {player.reb ? player.reb.toFixed(1) : 0}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-text-muted">{t("ast_label")}</span>
                      <div className="font-mono text-body font-extrabold text-text-primary">
                        {player.ast ? player.ast.toFixed(1) : 0}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 5 Tactical Archetypes Grid */}
        <section className="space-y-5">
          <div>
            <h2 className="text-heading font-extrabold tracking-tight text-text-primary flex items-center gap-2">
              <Icon name="viewGrid" className="h-5 w-5 text-info" />
              {t("taxonomy_title")}
            </h2>
            <p className="text-caption font-medium text-text-secondary mt-0.5">
              {t("taxonomy_subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {archetypeClusters.map((cluster) => {
                            return (
                <div
                  key={cluster.id}
                  className={`rounded-[var(--radius-card)] border bg-surface-1 p-5 shadow-soft transition-all flex flex-col justify-between ${cluster.accent}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className={`p-2 rounded-[var(--radius-lg)] border ${cluster.badgeColor}`}>
                        <Icon name={cluster.iconName} className="h-5 w-5" />
                      </div>
                      <span className="rounded-full border border-border-subtle bg-surface-2 px-2.5 py-0.5 font-mono text-[10px] font-bold text-text-secondary">
                        {t("cluster_label")} #{cluster.id + 1}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-body font-bold text-text-primary">
                        {t(cluster.nameKey)}
                      </h3>
                      <p className="mt-1.5 text-caption text-text-secondary leading-relaxed font-medium">
                        {t(cluster.descKey)}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-border-subtle pt-3 mt-4">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
                      {t("archetype_examples_label")}
                    </span>
                    <p className="text-caption font-semibold text-text-primary mt-0.5">
                      {cluster.examples}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

      </main>

      {/* Clean Footer */}
      <footer className="border-t border-border-subtle bg-surface-1 py-8 text-center text-caption text-text-secondary">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-black text-text-primary">Archetype<span className="text-accent">NBA</span></span>
            <span>•</span>
            <span>{t("footer_engine")}</span>
          </div>
          <div>
            <span>{t("footer_db_info")}</span>
          </div>
        </div>
      </footer>

      </div>
    </div>
  );
}
