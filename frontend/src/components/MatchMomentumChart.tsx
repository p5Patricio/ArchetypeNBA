"use client";

import React, { useState } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

export interface MatchMomentumPoint {
  minute: number;
  quarter: number;
  score_differential: number;
  possession_momentum: number;
  lead_team: number;
  event_highlight_es?: string;
  event_highlight_en?: string;
}

export interface MatchMomentumTimelineData {
  team1_name: string;
  team2_name: string;
  points: MatchMomentumPoint[];
  largest_lead_team1: number;
  largest_lead_team2: number;
  lead_changes: number;
  clutch_swing_minute: number;
}

interface MatchMomentumChartProps {
  timeline: MatchMomentumTimelineData;
}

export const MatchMomentumChart: React.FC<MatchMomentumChartProps> = ({ timeline }) => {
  const { language } = usePreferences();
  const [hoveredPoint, setHoveredPoint] = useState<MatchMomentumPoint | null>(null);

  // SVG Dimension Constants
  const width = 600;
  const height = 200;
  const paddingX = 40;
  const paddingY = 25;
  const graphWidth = width - 2 * paddingX;
  const graphHeight = height - 2 * paddingY;
  const centerY = paddingY + graphHeight / 2;

  // Max momentum range is -100 to +100
  const maxRange = 100;

  const getX = (min: number) => paddingX + (min / 48.0) * graphWidth;
  const getY = (mom: number) => centerY - (mom / maxRange) * (graphHeight / 2);

  // Build SVG Path points
  const pointsString = (timeline.points || [])
    .map((p) => `${getX(p.minute)},${getY(p.possession_momentum)}`)
    .join(" ");

  // Build Area Path for Team 1 (upper half) and Team 2 (lower half)
  const areaPointsT1 = [
    `${getX(1)},${centerY}`,
    ...(timeline.points || []).map((p) => `${getX(p.minute)},${Math.min(getY(p.possession_momentum), centerY)}`),
    `${getX(48)},${centerY}`,
  ].join(" ");

  const areaPointsT2 = [
    `${getX(1)},${centerY}`,
    ...(timeline.points || []).map((p) => `${getX(p.minute)},${Math.max(getY(p.possession_momentum), centerY)}`),
    `${getX(48)},${centerY}`,
  ].join(" ");

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-7 shadow-soft">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-border-subtle gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-lg)] bg-accent/10 text-accent border border-accent/30">
            <Icon name="momentum" className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-body font-extrabold uppercase tracking-wider text-text-primary">
              {language === "es" ? "Flujo de Momentum Táctico (48 Minutos)" : "48-Minute Match Momentum Curve"}
            </h3>
          </div>
        </div>

        {/* Tactical Key Insights */}
        <div className="flex flex-wrap items-center gap-4 text-caption font-mono text-text-secondary">
          <div>
            <span className="text-text-muted">{language === "es" ? "Cambios Liderato:" : "Lead Swings:"}</span>{" "}
            <strong className="text-text-primary">{timeline.lead_changes}</strong>
          </div>
          <div>
            <span className="text-text-muted">{timeline.team1_name}:</span>{" "}
            <strong className="text-accent">+{timeline.largest_lead_team1}</strong>
          </div>
          <div>
            <span className="text-text-muted">{timeline.team2_name}:</span>{" "}
            <strong className="text-info">+{timeline.largest_lead_team2}</strong>
          </div>
        </div>
      </div>

      {/* Team Labels */}
      <div className="flex justify-between items-center text-caption font-bold mt-3 px-2">
        <div className="flex items-center gap-1.5 text-accent font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-accent shadow-soft" />
          <span>▲ {timeline.team1_name} (+ Momentum)</span>
        </div>
        <div className="flex items-center gap-1.5 text-info font-mono">
          <span>▼ {timeline.team2_name} (- Momentum)</span>
          <span className="w-2.5 h-2.5 rounded-full bg-info shadow-soft" />
        </div>
      </div>

      {/* SVG Chart Area */}
      <div className="relative mt-2 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={language === "es" ? `Curva de momentum entre ${timeline.team1_name} y ${timeline.team2_name}` : `Momentum chart between ${timeline.team1_name} and ${timeline.team2_name}`}
        >
          <title>{language === "es" ? "Flujo de momentum" : "Match momentum"}</title>
          <defs>
            {/* Team 1 Gradient */}
            <linearGradient id="gradT1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>

            {/* Team 2 Gradient */}
            <linearGradient id="gradT2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--info)" stopOpacity="0.02" />
              <stop offset="100%" stopColor="var(--info)" stopOpacity="0.25" />
            </linearGradient>
          </defs>

          {/* Quarter Divider Vertical Lines */}
          {[12, 24, 36, 48].map((qMin, idx) => (
            <g key={`q-${qMin}`}>
              <line
                x1={getX(qMin)}
                y1={paddingY}
                x2={getX(qMin)}
                y2={height - paddingY}
                stroke="var(--border-subtle)"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text
                x={getX(qMin) - 16}
                y={height - paddingY + 14}
                fill="var(--text-muted)"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="700"
              >
                Q{idx + 1}
              </text>
            </g>
          ))}

          {/* Center Zero Line */}
          <line
            x1={paddingX}
            y1={centerY}
            x2={width - paddingX}
            y2={centerY}
            stroke="var(--border-strong)"
            strokeWidth="1.5"
          />

          {/* Area Fills */}
          <polygon points={areaPointsT1} fill="url(#gradT1)" />
          <polygon points={areaPointsT2} fill="url(#gradT2)" />

          {/* Main Polyline Curve */}
          <polyline
            fill="none"
            stroke="var(--text-primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={pointsString}
          />

          {/* Interactive Data Points */}
          {(timeline.points || []).map((p) => {
            const isHovered = hoveredPoint?.minute === p.minute;
            const dotColor = p.possession_momentum >= 0 ? "var(--accent)" : "var(--info)";
            const px = getX(p.minute);
            const py = getY(p.possession_momentum);

            return (
              <g
                key={p.minute}
                className="cursor-pointer"
                tabIndex={0}
                role="img"
                aria-label={`${language === "es" ? "Minuto" : "Minute"} ${p.minute}, Q${p.quarter}, ${language === "es" ? "diferencial" : "differential"} ${p.score_differential >= 0 ? `+${p.score_differential}` : p.score_differential}`}
                onClick={() => setHoveredPoint(p)}
                onMouseEnter={() => setHoveredPoint(p)}
                onMouseLeave={() => setHoveredPoint(null)}
                onFocus={() => setHoveredPoint(p)}
                onBlur={() => setHoveredPoint(null)}
              >
                <circle cx={px} cy={py} r={18} fill="transparent" pointerEvents="all" />
                <circle
                  cx={px}
                  cy={py}
                  r={isHovered ? 6 : 3}
                  fill={dotColor}
                  stroke="var(--surface-1)"
                  strokeWidth={isHovered ? 2 : 1}
                  pointerEvents="none"
                />
              </g>
            );
          })}
        </svg>

        {/* Screen-reader accessible summary table */}
        <table className="sr-only-table">
          <caption>
            {language === "es"
              ? `Momentum por minuto entre ${timeline.team1_name} y ${timeline.team2_name}`
              : `Minute-by-minute momentum between ${timeline.team1_name} and ${timeline.team2_name}`}
          </caption>
          <thead>
            <tr>
              <th>{language === "es" ? "Minuto" : "Minute"}</th>
              <th>{language === "es" ? "Cuarto" : "Quarter"}</th>
              <th>{language === "es" ? "Diferencial" : "Differential"}</th>
              <th>{language === "es" ? "Momentum" : "Momentum"}</th>
            </tr>
          </thead>
          <tbody>
            {(timeline.points || []).map((p) => (
              <tr key={`sr-m-${p.minute}`}>
                <td>{p.minute}&apos;</td>
                <td>Q{p.quarter}</td>
                <td>{p.score_differential >= 0 ? `+${p.score_differential}` : p.score_differential}</td>
                <td>{p.possession_momentum}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Hover Highlight Tooltip */}
        {hoveredPoint && (
          <div
            className="absolute top-2 left-1/2 -translate-x-1/2 bg-surface-3 text-text-primary border border-border-strong rounded-[var(--radius-card)] p-3 shadow-raised text-caption max-w-sm pointer-events-none animate-in fade-in"
          >
            <div className="flex items-center justify-between gap-4 font-mono pb-1 border-b border-border-strong">
              <span className="font-bold text-warning">{language === "es" ? "Minuto" : "Minute"} {hoveredPoint.minute}&apos; (Q{hoveredPoint.quarter})</span>
              <span className="font-bold">
                {hoveredPoint.score_differential >= 0 ? `+${hoveredPoint.score_differential}` : hoveredPoint.score_differential} {language === "es" ? "Dif." : "Diff."}
              </span>
            </div>
            <div className="mt-1.5 text-caption text-text-muted leading-tight">
              {language === "es"
                ? hoveredPoint.event_highlight_es || "Posesiones clave y rotación táctica en cancha."
                : hoveredPoint.event_highlight_en || "Key possession and tactical transition."}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
