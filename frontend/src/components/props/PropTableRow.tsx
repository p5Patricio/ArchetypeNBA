"use client";

import React, { useState } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamLogo } from "@/components/TeamLogo";
import { usePreferences } from "@/context/PreferencesContext";
import type { PropItem } from "@/lib/api";
import { Icon } from "@/components/icons/registry";
import { formatOdds, getSideView } from "./PropCard";

interface PropTableRowProps {
  prop: PropItem;
}

export function PropTableRow({ prop }: PropTableRowProps) {
  const { language } = usePreferences();
  const [isExpanded, setIsExpanded] = useState(false);
  const isEs = language === "es";

  const sideView = getSideView(prop);
  const hasPositiveEV = prop.expected_value_pct > 0;

  // Stat badge
  const getStatBadge = (statType: string) => {
    const st = statType.toUpperCase();
    if (st === "PTS") return { label: isEs ? "PTS" : "PTS", color: "bg-accent/10 border-accent/30 text-accent" };
    if (st === "REB") return { label: isEs ? "REB" : "REB", color: "bg-info/10 border-info/30 text-info" };
    if (st === "AST") return { label: isEs ? "AST" : "AST", color: "bg-success/10 border-success/30 text-success" };
    return { label: "PRA", color: "bg-accent/10 border-accent/30 text-accent" };
  };
  const statBadge = getStatBadge(prop.stat_type);

  // Recommendation badge style
  const getRecBadge = (rec: string) => {
    const r = rec.toUpperCase();
    const strength = r.startsWith("STRONG") ? (isEs ? "FUERTE" : "STRONG") : (isEs ? "LEVE" : "LEAN");
    if (r.includes("OVER")) {
      return {
        bg: "bg-success/10 border-success/30 text-success",
        text: `OVER (${strength})`,
        icon: "trendUp" as const,
      };
    }
    if (r.includes("UNDER")) {
      return {
        bg: "bg-danger/10 border-danger/30 text-danger",
        text: `UNDER (${strength})`,
        icon: "trendDown" as const,
      };
    }
    return {
      bg: "bg-surface-2 border-border-subtle text-text-secondary",
      text: "PASS",
      icon: "verified" as const,
    };
  };
  const rec = getRecBadge(prop.recommendation);
  
  return (
    <>
      <tr
        className={`border-b border-border-subtle hover:bg-surface-2 transition-colors text-caption ${
          hasPositiveEV ? "bg-success/10" : ""
        }`}
      >
        {/* Player Name and Team */}
        <th scope="row" className="py-3 px-4 text-left font-normal">
          <div className="flex items-center gap-2.5">
            <PlayerAvatar
              playerName={prop.player_name}
              size={36}
              className="rounded-[var(--radius-lg)] ring-1 ring-border-subtle shrink-0"
            />
            <div className="min-w-0">
              <span className="font-black text-text-primary block truncate">
                {prop.player_name}
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="inline-flex items-center gap-1 px-1 py-0.2 rounded-[var(--radius-xs)] bg-surface-2 text-[9px] font-bold text-text-primary">
                  <TeamLogo abbreviation={prop.team} size={10} />
                  <span>{prop.team}</span>
                </div>
                <span className={`px-1.5 py-0.2 rounded-[var(--radius-xs)] border text-[9px] font-bold ${statBadge.color}`}>
                  {statBadge.label}
                </span>
              </div>
            </div>
          </div>
        </th>

        {/* Line & Side */}
        <td className="py-3 px-3 font-semibold text-text-primary tabular-nums">
          <div className="flex items-baseline gap-1">
            <span className="font-bold">{sideView.label}</span>
            <span className="font-black">{prop.line}</span>
          </div>
          <span className="text-[11px] font-mono text-accent tabular-nums">
            {formatOdds(sideView.price)}
          </span>
          {prop.bookmaker && (
            <span className="block text-[9px] text-text-muted truncate max-w-[80px]">
              {prop.bookmaker}
            </span>
          )}
        </td>

        {/* Projections & Probabilities */}
        <td className="py-3 px-3 text-center tabular-nums">
          <div className="font-mono font-bold text-text-primary text-[11px]">
            {sideView.modelPct.toFixed(1)}%
          </div>
          <div className="text-[10px] font-mono text-text-muted">
            vs {sideView.bookPct.toFixed(1)}%
          </div>
        </td>

        {/* Model Edge */}
        <td className="py-3 px-3 text-center tabular-nums">
          <span
            className={`font-mono font-black text-caption ${
              prop.edge_pct > 0 ? "text-success" : "text-text-secondary"
            }`}
          >
            {prop.edge_pct > 0 ? `+${prop.edge_pct.toFixed(1)}%` : `${prop.edge_pct.toFixed(1)}%`}
          </span>
        </td>

        {/* Expected Value */}
        <td className="py-3 px-3 text-center tabular-nums">
          <span
            className={`inline-block px-2 py-0.5 rounded-[var(--radius-md)] font-mono font-black text-caption ${
              prop.expected_value_pct > 0
                ? "bg-success/10 text-success border border-success/30"
                : "bg-surface-2 text-text-secondary border border-border-subtle"
            }`}
          >
            {prop.expected_value_pct > 0
              ? `+${prop.expected_value_pct.toFixed(1)}%`
              : `${prop.expected_value_pct.toFixed(1)}%`}
          </span>
        </td>

        {/* Recommendation */}
        <td className="py-3 px-3 text-center">
          <div
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-md)] text-[11px] font-black tracking-wide border shadow-soft ${rec.bg}`}
          >
            <Icon name={rec.icon} className="h-3 w-3 shrink-0" />
            <span>{rec.text}</span>
          </div>
        </td>

        {/* Details toggle button */}
        <td className="py-3 px-3 text-right">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={`${isEs ? "Ver detalles de" : "View details for"} ${prop.player_name}`}
            className="rounded-[var(--radius-md)] p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
          >
            {isExpanded ? <Icon name="chevronUp" className="h-4 w-4" /> : <Icon name="chevronDown" className="h-4 w-4" />}
          </button>
        </td>
      </tr>

      {/* Expandable row with reasoning and Monte Carlo distribution */}
      {isExpanded && (
        <tr className="bg-surface-2 border-b border-border-subtle">
          <td colSpan={7} className="py-3 px-6 text-caption">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                  {isEs ? "Distribución Monte Carlo (10,000 corridas)" : "Monte Carlo Distribution (10k runs)"}
                </span>
                <div className="flex items-center gap-4 text-caption font-mono">
                  <span>
                    {isEs ? "Media:" : "Mean:"}{" "}
                    <strong className="text-text-primary">{prop.projected_mean.toFixed(1)}</strong>
                  </span>
                  <span>
                    {isEs ? "Mediana:" : "Median:"}{" "}
                    <strong className="text-text-primary">{prop.projected_median.toFixed(1)}</strong>
                  </span>
                  <span>
                    P10-P90:{" "}
                    <strong className="text-text-primary">
                      [{prop.projected_p10.toFixed(1)} — {prop.projected_p90.toFixed(1)}]
                    </strong>
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-black text-accent inline-flex items-center gap-1">
                  <Icon name="sparkle" className="h-3 w-3 text-accent" />
                  <span>Gemini AI Context ({isEs ? "Riesgo:" : "Risk:"} {prop.risk_level})</span>
                </span>
                <p className="text-[11px] text-text-secondary leading-relaxed font-normal">
                  {prop.reasoning}
                </p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
