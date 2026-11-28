"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { getHallOfFame, type HOFPlayerItem } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

import { PageHeader } from "@/components/PageHeader";
export default function HallOfFamePage() {
  const { t, language } = usePreferences();
  const [hofList, setHofList] = useState<HOFPlayerItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterTab, setFilterTab] = useState<"all" | "inducted" | "active" | "international">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  useEffect(() => {
    setLoading(true);
    getHallOfFame()
      .then((data) => setHofList(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filteredList = hofList.filter((player) => {
    // Tab filter
    if (filterTab === "inducted" && player.status !== "inducted") return false;
    if (filterTab === "active" && !player.status.startsWith("active")) return false;
    if (filterTab === "international" && player.olympic_medals.length === 0 && player.fiba_accolades.length === 0) {
      return false;
    }

    // Search query
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      player.player_name.toLowerCase().includes(q) ||
      player.team_abbreviation.toLowerCase().includes(q) ||
      player.primary_archetype.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-warning/10 selection:text-warning">
      
      {/* Navigation */}
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
      />

      <div className="">
        {/* Hero Section */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-warning/10 via-surface-2 to-surface-1 py-14 lg:py-20 shadow-soft">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center space-y-5">
            
            {/* Crown Tag */}
            <div className="inline-flex items-center gap-2 rounded-full border border-warning/30 bg-warning/10 px-4 py-1 text-caption font-black text-warning shadow-soft">
              <Icon name="champion" className="h-3.5 w-3.5 text-warning" />
              <span>NAISMITH MEMORIAL BASKETBALL HALL OF FAME</span>
            </div>

            {/* Headline */}
            <PageHeader icon="hallOfFame" title={t("page_hof_title")} description={t("page_hof_subtitle")} />
{/* Search Bar */}
            <div className="w-full max-w-xl pt-2">
              <div className="relative flex items-center rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-1 p-1.5 shadow-soft transition focus-within:border-warning/30 focus-within:ring-4 focus-within:ring-warning/50">
                <Icon name="search" className="ml-3 h-5 w-5 text-warning shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={language === "es" ? "Buscar leyenda o candidato..." : "Search legend or contender..."}
                  className="w-full bg-transparent px-3 py-2 text-body font-medium text-text-primary placeholder:text-text-muted outline-none"
                />
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        
        {/* Filter Tabs Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
          <div className="flex items-center rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-1 shadow-soft flex-wrap gap-1">
            <button
              onClick={() => setFilterTab("all")}
              className={`rounded-[var(--radius-lg)] px-4 py-1.5 text-caption font-bold transition ${
                filterTab === "all"
                  ? "bg-surface-3 text-text-primary shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {t("hof_tab_all", { count: hofList.length })}
            </button>
            <button
              onClick={() => setFilterTab("inducted")}
              className={`flex items-center gap-1.5 rounded-[var(--radius-lg)] px-4 py-1.5 text-caption font-bold transition ${
                filterTab === "inducted"
                  ? "bg-warning text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              👑 {t("hof_tab_inducted")}
            </button>
            <button
              onClick={() => setFilterTab("active")}
              className={`flex items-center gap-1.5 rounded-[var(--radius-lg)] px-4 py-1.5 text-caption font-bold transition ${
                filterTab === "active"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              ⚡ {t("hof_tab_active")}
            </button>
            <button
              onClick={() => setFilterTab("international")}
              className={`flex items-center gap-1.5 rounded-[var(--radius-lg)] px-4 py-1.5 text-caption font-bold transition ${
                filterTab === "international"
                  ? "bg-info text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              🥇 {t("hof_tab_international")}
            </button>
          </div>

          <span className="text-caption font-semibold text-text-secondary">
            {filteredList.length} {language === "es" ? "figuras encontradas" : "figures listed"}
          </span>
        </div>

        {/* Player Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-64 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 animate-pulse shadow-soft" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredList.map((player) => {
              const isInducted = player.status === "inducted";
              const isLock = player.status === "active_lock";
              const probPercent = Math.round(player.hof_probability * 100);

              return (
                <div
                  key={player.player_id}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft hover:border-border-subtle hover:shadow-soft transition-all flex flex-col justify-between space-y-5"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <PlayerAvatar
                        playerId={player.player_id}
                        playerName={player.player_name}
                        headshotUrl={player.headshot_url}
                        size={68}
                        className="border-2 border-border-subtle shadow-soft shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-[var(--radius-xs)] bg-surface-2 px-2 py-0.5 font-mono text-caption font-bold text-text-primary">
                            {player.team_abbreviation}
                          </span>
                          <span className="text-caption font-semibold text-text-muted">
                            {player.career_span}
                          </span>
                        </div>
                        <h2 className="text-heading font-black text-text-primary mt-1">
                          {player.player_name}
                        </h2>
                        <p className="text-caption font-semibold text-info mt-0.5">
                          {player.primary_archetype}
                        </p>
                      </div>
                    </div>

                    {/* HOF Probability / Induction Badge */}
                    <div className="text-right shrink-0">
                      {isInducted ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-caption font-black text-warning shadow-soft">
                          👑 {t("hof_inducted_year", { year: player.induction_year || 2020 })}
                        </div>
                      ) : (
                        <div className="flex flex-col items-end">
                          <span className="text-[10px] uppercase font-bold text-text-muted">
                            {t("hof_prob_label")}
                          </span>
                          <div className={`font-mono text-heading font-black ${isLock ? "text-success" : "text-accent"}`}>
                            {probPercent === 100 ? "100%" : `${(player.hof_probability * 100).toFixed(1)}%`}
                          </div>
                          <span className={`text-[10px] font-bold ${isLock ? "text-success" : "text-accent"}`}>
                            {isLock ? t("hof_status_lock") : (probPercent > 80 ? t("hof_status_high") : t("hof_status_rising"))}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Accolades Counters Pills */}
                  <div className="flex flex-wrap gap-2 border-y border-border-subtle py-3">
                    {player.nba_championships > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-warning/30 bg-warning/10 px-2.5 py-1 text-caption font-black text-warning">
                        🏆 {t("hof_rings", { count: player.nba_championships })}
                      </span>
                    )}
                    {player.mvp_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-accent/30 bg-accent/10 px-2.5 py-1 text-caption font-black text-accent">
                        🌟 {t("hof_mvps", { count: player.mvp_count })}
                      </span>
                    )}
                    {player.finals_mvp_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-danger/30 bg-danger/10 px-2.5 py-1 text-caption font-black text-danger">
                        🏅 {t("hof_fmvps", { count: player.finals_mvp_count })}
                      </span>
                    )}
                    {player.all_star_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-info/30 bg-info/10 px-2.5 py-1 text-caption font-bold text-info">
                        ⭐ {t("hof_allstars", { count: player.all_star_count })}
                      </span>
                    )}
                    {player.all_nba_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border-subtle bg-surface-2 px-2.5 py-1 text-caption font-bold text-text-primary">
                        🎖️ {t("hof_allnba", { count: player.all_nba_count })}
                      </span>
                    )}
                    {player.dpoy_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-success/30 bg-success/10 px-2.5 py-1 text-caption font-bold text-success">
                        🛡️ {t("hof_dpoy", { count: player.dpoy_count })}
                      </span>
                    )}
                  </div>

                  {/* International, FIBA & NCAA Accolades */}
                  {(player.olympic_medals.length > 0 || player.fiba_accolades.length > 0 || player.ncaa_accolades.length > 0) && (
                    <div className="space-y-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3 text-caption">
                      {player.olympic_medals.length > 0 && (
                        <div className="flex items-start gap-2">
                          <span className="font-bold text-text-secondary shrink-0 flex items-center gap-1">
                            <Icon name="achievement" className="h-3.5 w-3.5 text-warning" />
                            {t("hof_olympics_title")}
                          </span>
                          <span className="font-semibold text-text-primary">
                            {player.olympic_medals.join(" • ")}
                          </span>
                        </div>
                      )}

                      {player.fiba_accolades.length > 0 && (
                        <div className="flex items-start gap-2">
                          <span className="font-bold text-text-secondary shrink-0 flex items-center gap-1">
                            <Icon name="international" className="h-3.5 w-3.5 text-info" />
                            FIBA:
                          </span>
                          <span className="font-semibold text-text-primary">
                            {player.fiba_accolades.join(" • ")}
                          </span>
                        </div>
                      )}

                      {player.ncaa_accolades.length > 0 && (
                        <div className="flex items-start gap-2">
                          <span className="font-bold text-text-secondary shrink-0 flex items-center gap-1">
                            <Icon name="draft" className="h-3.5 w-3.5 text-info" />
                            {t("hof_ncaa_title")}
                          </span>
                          <span className="font-semibold text-text-primary">
                            {player.ncaa_accolades.join(" • ")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Career Peak Metrics & Tactical Summary */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-4 gap-2 text-center text-caption">
                      <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-2">
                        <div className="text-[10px] uppercase font-bold text-text-muted">PPG</div>
                        <div className="font-mono text-body font-black text-text-primary">{player.career_ppg.toFixed(1)}</div>
                      </div>
                      <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-2">
                        <div className="text-[10px] uppercase font-bold text-text-muted">RPG</div>
                        <div className="font-mono text-body font-black text-text-primary">{player.career_rpg.toFixed(1)}</div>
                      </div>
                      <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-2">
                        <div className="text-[10px] uppercase font-bold text-text-muted">APG</div>
                        <div className="font-mono text-body font-black text-text-primary">{player.career_apg.toFixed(1)}</div>
                      </div>
                      <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-2">
                        <div className="text-[10px] uppercase font-bold text-text-muted">PEAK PER</div>
                        <div className="font-mono text-body font-black text-accent">{player.peak_per.toFixed(1)}</div>
                      </div>
                    </div>

                    <p className="text-caption font-medium text-text-secondary leading-relaxed">
                      {language === "es" ? player.tactical_summary : player.tactical_summary_en}
                    </p>
                  </div>

                  {/* Card Footer Link */}
                  <div className="border-t border-border-subtle pt-3">
                    <Link
                      href={`/player/${encodeURIComponent(player.player_name)}`}
                      className="group flex items-center justify-between text-caption font-bold text-text-primary hover:text-accent transition"
                    >
                      <span>{language === "es" ? "Ver Scouting Lab & Radar 7D" : "Inspect Scouting Lab & 7D Radar"}</span>
                      <Icon name="arrowRight" className="h-4 w-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </Link>
                  </div>

                </div>
              );
            })}
          </div>
        )}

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
