"use client";

import React, { useId, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/icons/registry";
import { PlayerMatchupAnalysisResponse } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

interface MatchupTrackingCardProps {
  data: PlayerMatchupAnalysisResponse;
  onMinPossessionsChange?: (minPoss: number) => void;
  currentMinPossessions?: number;
}

export function MatchupTrackingCard({
  data,
  onMinPossessionsChange,
  currentMinPossessions = 10,
}: MatchupTrackingCardProps) {
  const { t } = usePreferences();
  const tableId = useId();
  const [activeTab, setActiveTab] = useState<"all" | "kryptonite" | "mismatch" | "playmaker">("all");
  const [expandedDefenderId, setExpandedDefenderId] = useState<number | null>(null);

  const { baseline, matchups, top_stoppers, top_targets } = data;

  // Filter defenders according to active category tab
  const displayedMatchups = matchups.filter((item) => {
    if (activeTab === "kryptonite") return item.classification === "kryptonite";
    if (activeTab === "mismatch") return item.classification === "mismatch_exploited";
    if (activeTab === "playmaker") return item.classification === "playmaker_trigger";
    return true;
  });

  const toggleExpand = (defId: number) => {
    setExpandedDefenderId(expandedDefenderId === defId ? null : defId);
  };

  // Directional delta badge
  const renderDeltaBadge = (
    delta: number,
    isGoodWhenHigher: boolean = false,
    suffix: string = ""
  ) => {
    if (Math.abs(delta) < 0.1) {
      return (
        <span className="inline-flex items-center gap-0.5 text-caption font-mono text-text-muted font-semibold">
          <Icon name="neutral" className="w-3 h-3" /> 0.0{suffix}
        </span>
      );
    }

    const isPositive = delta > 0;
    // Lower opponent PTS, AST, TS% is good for defense (green reduction).
    // Higher opponent TOV caused is good for defense (green increase).
    const isGood = isGoodWhenHigher ? isPositive : !isPositive;

    const colorClass = isGood
      ? "text-success bg-success/10 border-success/30"
      : "text-danger bg-danger/10 border-danger/30";

    const trendIcon = isPositive ? "trendUp" : "trendDown";
    const formatted = Math.abs(delta).toFixed(1);

    return (
      <span
        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-caption font-mono font-bold border ${colorClass}`}
      >
        <Icon name={trendIcon} className="w-3 h-3 stroke-[2.5]" />
        {formatted}
        {suffix}
      </span>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      {/* Player Profile & Baseline Header Card */}
      <div className="bg-surface-1 border border-border-subtle rounded-[var(--radius-xl)] p-6 sm:p-8 shadow-soft">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Player Identity */}
          <div className="flex items-center gap-5">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-1 shadow-soft overflow-hidden shrink-0">
              <Image
                src={
                  data.player_headshot_url ||
                  `https://cdn.nba.com/headshots/nba/latest/260x190/${data.player_id}.png`
                }
                alt={data.player_name}
                width={96}
                height={96}
                className="w-full h-full object-cover rounded-[var(--radius-lg)]"
                unoptimized
              />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-0.5 text-caption font-bold text-accent shadow-soft mb-1.5">
                <Icon name="hot" className="w-3.5 h-3.5 text-accent" />
                {t("matchup_card_badge")}
              </div>
              <h2 className="text-title sm:text-display font-black tracking-tight text-text-primary uppercase">
                {data.player_name}
              </h2>
              <p className="text-caption font-semibold text-text-muted uppercase tracking-wider mt-1">
                {t("matchup_card_norm")} • {baseline.seasons.join(" / ")}
              </p>
            </div>
          </div>

          {/* Clean Baseline Stats Grid */}
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3 bg-surface-2 border border-border-subtle p-3 sm:p-4 rounded-[var(--radius-card)]">
            <div className="px-2 text-center">
              <div className="text-caption font-bold text-text-muted uppercase">PTS / 75</div>
              <div className="font-mono text-heading sm:text-title font-black text-text-primary">{baseline.pts_per_75}</div>
            </div>
            <div className="px-2 border-l border-border-subtle text-center">
              <div className="text-caption font-bold text-text-muted uppercase">AST / 75</div>
              <div className="font-mono text-heading sm:text-title font-black text-text-primary">{baseline.ast_per_75}</div>
            </div>
            <div className="px-2 border-l border-border-subtle text-center">
              <div className="text-caption font-bold text-accent uppercase">TS%</div>
              <div className="font-mono text-heading sm:text-title font-black text-accent">{baseline.ts_pct}%</div>
            </div>
            <div className="px-2 border-l border-border-subtle text-center">
              <div className="text-caption font-bold text-text-muted uppercase">TOV / 75</div>
              <div className="font-mono text-heading sm:text-title font-black text-text-primary">{baseline.tov_per_75}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-surface-1 border border-border-subtle rounded-[var(--radius-xl)] shadow-soft overflow-hidden">
        {/* Controls Toolbar */}
        <div className="px-6 py-4 border-b border-border-subtle bg-surface-2 flex flex-wrap items-center justify-between gap-4">
          {/* Segmented Category Tabs */}
          <div
            role="tablist"
            aria-label={t("matchup_tabs_aria")}
            className="flex flex-wrap items-center gap-1.5 p-1 bg-surface-3 rounded-[var(--radius-lg)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "all"}
              onClick={() => setActiveTab("all")}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] text-caption font-bold transition-all cursor-pointer ${
                activeTab === "all"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {t("matchup_tab_all", { count: matchups.length })}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "kryptonite"}
              onClick={() => setActiveTab("kryptonite")}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] text-caption font-bold transition-all cursor-pointer ${
                activeTab === "kryptonite"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon name="defense" className="w-3.5 h-3.5" />
              {t("matchup_tab_kryptonite", { count: top_stoppers.length })}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mismatch"}
              onClick={() => setActiveTab("mismatch")}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] text-caption font-bold transition-all cursor-pointer ${
                activeTab === "mismatch"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon name="goal" className="w-3.5 h-3.5" />
              {t("matchup_tab_mismatch", { count: top_targets.length })}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "playmaker"}
              onClick={() => setActiveTab("playmaker")}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] text-caption font-bold transition-all cursor-pointer ${
                activeTab === "playmaker"
                  ? "bg-accent text-text-inverse shadow-soft"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon name="energy" className="w-3.5 h-3.5" />
              {t("matchup_tab_playmaker")}
            </button>
          </div>

          {/* Possessions Threshold Selector */}
          {onMinPossessionsChange && (
            <div className="flex flex-wrap items-center gap-2 text-caption font-semibold text-text-secondary">
              <span className="text-text-secondary">{t("matchup_min_poss")}</span>
              <div
                role="group"
                aria-label={t("matchup_min_poss_aria")}
                className="flex items-center gap-1.5"
              >
                {[10, 25, 40, 60].map((poss) => {
                  const isActive = currentMinPossessions === poss;
                  return (
                    <button
                      key={poss}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onMinPossessionsChange(poss)}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-3 py-2 rounded-[var(--radius-md)] text-caption font-bold border transition-colors cursor-pointer ${
                        isActive
                          ? "bg-accent text-text-inverse border-accent shadow-soft"
                          : "bg-surface-1 text-text-primary border-border-subtle hover:bg-surface-2"
                      }`}
                    >
                      {isActive && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                      <span>{poss}+</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-2 border-b border-border-subtle text-caption font-extrabold uppercase tracking-wider text-text-muted">
                <th className="py-3.5 px-6">{t("matchup_col_defender")}</th>
                <th className="py-3.5 px-4 text-center">PTS / 75</th>
                <th className="py-3.5 px-4 text-center">AST / 75</th>
                <th className="py-3.5 px-4 text-center">TS%</th>
                <th className="py-3.5 px-4 text-center">{t("matchup_col_tov")}</th>
                <th className="py-3.5 px-4 text-center">{t("matchup_col_impact")}</th>
                <th className="py-3.5 px-4 text-right">{t("matchup_col_detail")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {displayedMatchups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-text-muted font-medium">
                    <Icon name="metric" className="w-8 h-8 mx-auto mb-2 opacity-30 animate-pulse" />
                    {t("matchup_empty_filtered")}
                  </td>
                </tr>
              ) : (
                displayedMatchups.map((item) => {
                  const isExpanded = expandedDefenderId === item.defender_id;
                  const detailRowId = `${tableId}-detail-${item.defender_id}`;

                  let badgeStyle = "bg-surface-2 text-text-primary border-border-subtle";
                  if (item.classification === "kryptonite") {
                    badgeStyle = "bg-accent/10 text-accent border-accent/30";
                  } else if (item.classification === "mismatch_exploited") {
                    badgeStyle = "bg-accent/10 text-accent border-accent/30";
                  } else if (item.classification === "playmaker_trigger") {
                    badgeStyle = "bg-info/10 text-info border-info/30";
                  }

                  return (
                    <React.Fragment key={item.defender_id}>
                      <tr
                        onClick={() => toggleExpand(item.defender_id)}
                        className={`cursor-pointer transition-colors hover:bg-surface-2 ${
                          isExpanded ? "bg-surface-2" : ""
                        }`}
                      >
                        {/* Defender Avatar & Info (primary keyboard trigger) */}
                        <td className="py-3 px-6">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={detailRowId}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(item.defender_id);
                            }}
                            className="flex w-full min-h-11 items-center gap-3.5 rounded-[var(--radius-md)] text-left cursor-pointer"
                          >
                            <div className="relative w-10 h-10 rounded-full bg-surface-2 p-0.5 border border-border-subtle overflow-hidden shrink-0 shadow-soft">
                              <Image
                                src={
                                  item.defender_headshot_url ||
                                  `https://cdn.nba.com/headshots/nba/latest/260x190/${item.defender_id}.png`
                                }
                                alt={item.defender_name}
                                width={40}
                                height={40}
                                className="w-full h-full object-cover rounded-full"
                                unoptimized
                              />
                            </div>
                            <div>
                              <div className="font-extrabold text-body text-text-primary uppercase tracking-tight">
                                {item.defender_name}
                              </div>
                              <div className="text-caption font-medium text-text-muted">
                                {t("matchup_direct_poss", {
                                  poss: item.partial_poss,
                                  min: item.matchup_min,
                                })}
                              </div>
                            </div>
                          </button>
                        </td>

                        {/* PTS / 75 */}
                        <td className="py-4 px-4 text-center">
                          <div className="font-mono text-body font-black text-text-primary">
                            {item.pts_per_75}
                          </div>
                          <div className="mt-0.5">
                            {renderDeltaBadge(item.delta_pts, false)}
                          </div>
                        </td>

                        {/* AST / 75 */}
                        <td className="py-4 px-4 text-center">
                          <div className="font-mono text-body font-black text-text-primary">
                            {item.ast_per_75}
                          </div>
                          <div className="mt-0.5">
                            {renderDeltaBadge(item.delta_ast, false)}
                          </div>
                        </td>

                        {/* TS% */}
                        <td className="py-4 px-4 text-center">
                          <div className="font-mono text-body font-black text-accent">
                            {item.ts_pct}%
                          </div>
                          <div className="mt-0.5">
                            {renderDeltaBadge(item.delta_ts_pct, false, "%")}
                          </div>
                        </td>

                        {/* TOV / 75 */}
                        <td className="py-4 px-4 text-center">
                          <div className="font-mono text-body font-black text-text-primary">
                            {item.tov_per_75}
                          </div>
                          <div className="mt-0.5">
                            {renderDeltaBadge(item.delta_tov, true)}
                          </div>
                        </td>

                        {/* Impact Classification Badge */}
                        <td className="py-4 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-caption font-bold border ${badgeStyle}`}
                          >
                            {item.classification_label.split("/")[0].trim()}
                          </span>
                        </td>

                        {/* Expand Button */}
                        <td className="py-4 px-4 text-right">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={detailRowId}
                            aria-label={t("matchup_toggle_detail", { name: item.defender_name })}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(item.defender_id);
                            }}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center p-2 rounded-[var(--radius-md)] text-text-muted hover:text-text-primary hover:bg-surface-3 transition cursor-pointer"
                          >
                            {isExpanded ? (
                              <Icon name="chevronUp" className="w-5 h-5" />
                            ) : (
                              <Icon name="chevronDown" className="w-5 h-5" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Tactical Drawer */}
                      {isExpanded && (
                        <tr id={detailRowId} className="bg-surface-2">
                          <td colSpan={7} className="p-6 border-y border-border-subtle">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              {/* Shooting Splits */}
                              <div className="p-4 bg-surface-1 rounded-[var(--radius-card)] border border-border-subtle shadow-soft">
                                <h3 className="text-caption font-black uppercase tracking-wider text-text-muted mb-3 flex items-center gap-1.5">
                                  <Icon name="layers" className="w-3.5 h-3.5 text-accent" />
                                  {t("matchup_shooting_splits")}
                                </h3>
                                <div className="space-y-2 text-caption">
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_fg")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_fgm}/{item.matchup_fga} ({item.matchup_fg_pct}%)
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_3pt")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_fg3m}/{item.matchup_fg3a} ({item.matchup_fg3_pct}%)
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_ft")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_ftm}/{item.matchup_fta}
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_total_pts")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.player_pts} pts
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Playmaking & Fouls */}
                              <div className="p-4 bg-surface-1 rounded-[var(--radius-card)] border border-border-subtle shadow-soft">
                                <h3 className="text-caption font-black uppercase tracking-wider text-text-muted mb-3 flex items-center gap-1.5">
                                  <Icon name="metric" className="w-3.5 h-3.5 text-info" />
                                  {t("matchup_playmaking_fouls")}
                                </h3>
                                <div className="space-y-2 text-caption">
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_direct_ast")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_ast} ast
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_tov_forced")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_tov} {t("matchup_tov_unit")}
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_shooting_fouls")}</span>
                                    <span className="font-mono font-bold text-text-primary">
                                      {item.matchup_ftm > 0
                                        ? t("matchup_approx", { count: Math.round(item.matchup_fta / 2) })
                                        : "0"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-semibold">
                                    <span className="text-text-secondary">{t("matchup_seasons")}</span>
                                    <span className="font-semibold text-text-primary">
                                      {item.seasons.join(", ")}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Tactical Verdict */}
                              <div className="p-4 bg-surface-3 text-text-primary rounded-[var(--radius-card)] shadow-soft">
                                <h3 className="text-caption font-black uppercase tracking-wider text-accent mb-2 flex items-center gap-1.5">
                                  <Icon name="sparkle" className="w-3.5 h-3.5 text-accent" />
                                  {t("matchup_verdict_title")}
                                </h3>
                                <p className="text-caption text-text-secondary leading-relaxed">
                                  {item.classification === "kryptonite" &&
                                    t("matchup_verdict_kryptonite", {
                                      defender: item.defender_name,
                                      player: data.player_name,
                                      delta: Math.abs(item.delta_ts_pct),
                                    })}
                                  {item.classification === "mismatch_exploited" &&
                                    t("matchup_verdict_mismatch", {
                                      defender: item.defender_name,
                                      player: data.player_name,
                                      pts: item.pts_per_75,
                                      delta: item.delta_pts,
                                    })}
                                  {item.classification === "playmaker_trigger" &&
                                    t("matchup_verdict_playmaker", {
                                      defender: item.defender_name,
                                      player: data.player_name,
                                      ast: item.ast_per_75,
                                    })}
                                  {item.classification === "neutral" &&
                                    t("matchup_verdict_neutral", {
                                      defender: item.defender_name,
                                    })}
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
