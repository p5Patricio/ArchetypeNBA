"use client";

import React, { useState } from "react";
import { type PlayerShot } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface ShotChartProps {
  shots: PlayerShot[];
  playerName?: string;
  seasonLabel?: string;
  className?: string;
}

export function ShotChart({
  shots = [],
  playerName = "Jugador",
  seasonLabel = "2023-24",
  className = "",
}: ShotChartProps) {
  const { language } = usePreferences();
  const [filter, setFilter] = useState<"all" | "makes" | "misses">("all");
  const [hoveredShot, setHoveredShot] = useState<PlayerShot | null>(null);

  const filteredShots = shots.filter((s) => {
    if (filter === "makes") return s.made;
    if (filter === "misses") return !s.made;
    return true;
  });

  const totalAttempts = shots.length;
  const totalMakes = shots.filter((s) => s.made).length;
  const fgPct = totalAttempts > 0 ? ((totalMakes / totalAttempts) * 100).toFixed(1) : "0.0";

  const threeShots = shots.filter((s) => (s.shot_distance || 0) >= 22.0);
  const threeMakes = threeShots.filter((s) => s.made).length;
  const threePct = threeShots.length > 0 ? ((threeMakes / threeShots.length) * 100).toFixed(1) : "0.0";

  const rimShots = shots.filter((s) => (s.shot_distance || 0) <= 5.0);
  const rimMakes = rimShots.filter((s) => s.made).length;
  const rimPct = rimShots.length > 0 ? ((rimMakes / rimShots.length) * 100).toFixed(1) : "0.0";

  // Coordinate transformation:
  // NBA coords: x in [-250, 250], y in [-50, 420]
  // SVG viewBox: width=500, height=470
  // Basket center at (250, 52.5) in SVG
  const mapX = (x: number) => 250 + x;
  const mapY = (y: number) => 52.5 + y;

  return (
    <div className={`rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-5 ${className}`}>
      
      {/* Header with Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-[var(--radius-lg)] bg-accent/10 border border-accent/30 text-accent">
              <Icon name="shotZones" className="h-4 w-4" />
            </span>
            <h3 className="text-body font-extrabold tracking-tight text-text-primary">
              {language === "es" ? "Mapa de Tiro Espacial (Shot Chart)" : "Spatial Shot Chart (Shot Quality)"}
            </h3>
          </div>
          <p className="text-caption font-medium text-text-secondary mt-1">
            {language === "es"
              ? `Distribución de ${totalAttempts} tiros de campo en la temporada ${seasonLabel}`
              : `Distribution of ${totalAttempts} field goal attempts in season ${seasonLabel}`}
          </p>
        </div>

        {/* Filter Switcher */}
        <div className="flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-1 self-start sm:self-auto text-caption font-bold" role="group" aria-label={language === "es" ? "Filtrar tiros" : "Filter shots"}>
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
            className={`min-h-11 rounded-[var(--radius-md)] px-3 py-1 transition ${
              filter === "all"
                ? "bg-surface-1 text-text-primary shadow-soft border border-border-subtle"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {language === "es" ? "Todos" : "All"} ({shots.length})
          </button>
          <button
            type="button"
            aria-pressed={filter === "makes"}
            onClick={() => setFilter("makes")}
            className={`min-h-11 flex items-center gap-1 rounded-[var(--radius-md)] px-3 py-1 transition ${
              filter === "makes"
                ? "bg-success text-[var(--text-inverse)] shadow-soft"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Icon name="statusOk" className="h-3 w-3" aria-hidden />
            {language === "es" ? "Anotados" : "Makes"} ({totalMakes})
          </button>
          <button
            type="button"
            aria-pressed={filter === "misses"}
            onClick={() => setFilter("misses")}
            className={`min-h-11 flex items-center gap-1 rounded-[var(--radius-md)] px-3 py-1 transition ${
              filter === "misses"
                ? "bg-surface-3 text-text-primary shadow-soft"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Icon name="statusNegative" className="h-3 w-3" aria-hidden />
            {language === "es" ? "Fallados" : "Misses"} ({totalAttempts - totalMakes})
          </button>
        </div>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-3 gap-3 text-center text-caption">
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3">
          <span className="text-caption uppercase font-bold tracking-wide text-text-muted">
            {language === "es" ? "Efectividad Global" : "Overall FG%"}
          </span>
          <div className="font-mono text-heading font-black text-text-primary mt-0.5">{fgPct}%</div>
          <span className="text-caption font-semibold text-text-secondary">{totalMakes}/{totalAttempts} FGM</span>
        </div>

        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3">
          <span className="text-caption uppercase font-bold tracking-wide text-text-muted">
            {language === "es" ? "Tiro de 3 Puntos" : "3-Point FG%"}
          </span>
          <div className="font-mono text-heading font-black text-accent mt-0.5">{threePct}%</div>
          <span className="text-caption font-semibold text-text-secondary">{threeMakes}/{threeShots.length} 3PM</span>
        </div>

        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3">
          <span className="text-caption uppercase font-bold tracking-wide text-text-muted">
            {language === "es" ? "Efectividad en el Aro" : "Rim Finish FG%"}
          </span>
          <div className="font-mono text-heading font-black text-info mt-0.5">{rimPct}%</div>
          <span className="text-caption font-semibold text-text-secondary">{rimMakes}/{rimShots.length} RIM</span>
        </div>
      </div>

      {/* NBA Court SVG Representation with Stable Invisible Hitboxes */}
      <div className="relative mx-auto max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-3 shadow-inner">
        <svg
          viewBox="0 0 500 470"
          className="w-full h-auto select-none"
          role="img"
          aria-label={language === "es" ? `Mapa de tiros de ${playerName}: ${totalMakes} anotados y ${totalAttempts - totalMakes} fallados de ${totalAttempts} intentos` : `Shot chart for ${playerName}: ${totalMakes} made and ${totalAttempts - totalMakes} missed out of ${totalAttempts} attempts`}
        >
          <title>{language === "es" ? `Mapa de tiros de ${playerName}` : `${playerName} shot chart`}</title>
          {/* Court Outline & Background */}
          <rect x="0" y="0" width="500" height="470" fill="var(--surface-2)" stroke="var(--border-subtle)" strokeWidth="2" />

          {/* Half-Court Outer Border */}
          <rect x="10" y="10" width="480" height="450" fill="none" stroke="var(--border-strong)" strokeWidth="2" />

          {/* Center Court Circle at top */}
          <path d="M 190 460 A 60 60 0 0 1 310 460" fill="none" stroke="var(--border-strong)" strokeWidth="2" />

          {/* The Paint / Key (16ft wide = 160 units) */}
          <rect x="170" y="10" width="160" height="190" fill="var(--surface-3)" stroke="var(--border-strong)" strokeWidth="2" />

          {/* Free Throw Circle */}
          <circle cx="250" cy="200" r="60" fill="none" stroke="var(--border-strong)" strokeWidth="2" strokeDasharray="6,6" />
          <path d="M 190 200 A 60 60 0 0 0 310 200" fill="none" stroke="var(--border-strong)" strokeWidth="2" />

          {/* Restricted Area Arc (4ft = 40 units) */}
          <path d="M 210 52.5 A 40 40 0 0 0 290 52.5" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />

          {/* Backboard & Hoop */}
          <line x1="220" y1="40" x2="280" y2="40" stroke="var(--text-primary)" strokeWidth="3" />
          <circle cx="250" cy="52.5" r="9" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
          <line x1="250" y1="40" x2="250" y2="43.5" stroke="var(--accent)" strokeWidth="2" />

          {/* 3-Point Line (Corners: 22ft = 220 units; Arc: 23.75ft = 237.5 units) */}
          <line x1="30" y1="10" x2="30" y2="150" stroke="var(--border-strong)" strokeWidth="2" />
          <line x1="470" y1="10" x2="470" y2="150" stroke="var(--border-strong)" strokeWidth="2" />
          <path
            d="M 30 150 A 237.5 237.5 0 0 0 470 150"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="2"
          />

          {/* Render Shot Points with Stable Invisible Hitbox Group */}
          {filteredShots.map((shot, idx) => {
            const cx = mapX(shot.x);
            const cy = mapY(shot.y);
            const isHovered = hoveredShot === shot;
            const shotLabel = `${shot.made ? (language === "es" ? "Anotado" : "Made") : (language === "es" ? "Fallado" : "Missed")}, ${shot.shot_zone_basic || shot.action_type || (language === "es" ? "Tiro de campo" : "Field goal")}${shot.shot_distance ? `, ${shot.shot_distance} ft` : ""}`;

            return (
              <g
                key={idx}
                className="cursor-pointer"
                tabIndex={0}
                role="img"
                aria-label={shotLabel}
                onClick={() => setHoveredShot(shot)}
                onMouseEnter={() => setHoveredShot(shot)}
                onMouseLeave={() => {
                  if (hoveredShot === shot) {
                    setHoveredShot(null);
                  }
                }}
                onFocus={() => setHoveredShot(shot)}
                onBlur={() => {
                  if (hoveredShot === shot) {
                    setHoveredShot(null);
                  }
                }}
              >
                {/* Large Invisible Hitbox (>=24px target at common widths) */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={30}
                  fill="transparent"
                  pointerEvents="all"
                />

                {/* Visible Shot Marker */}
                {shot.made ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 5.5 : 3.5}
                    fill="var(--success)"
                    stroke="var(--surface-1)"
                    strokeWidth={isHovered ? 2 : 1.2}
                    pointerEvents="none"
                  />
                ) : (
                  <g pointerEvents="none">
                    <line
                      x1={cx - (isHovered ? 4 : 3)}
                      y1={cy - (isHovered ? 4 : 3)}
                      x2={cx + (isHovered ? 4 : 3)}
                      y2={cy + (isHovered ? 4 : 3)}
                      stroke="var(--danger)"
                      strokeWidth={isHovered ? 2.5 : 1.6}
                    />
                    <line
                      x1={cx + (isHovered ? 4 : 3)}
                      y1={cy - (isHovered ? 4 : 3)}
                      x2={cx - (isHovered ? 4 : 3)}
                      y2={cy + (isHovered ? 4 : 3)}
                      stroke="var(--danger)"
                      strokeWidth={isHovered ? 2.5 : 1.6}
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Persistent Floating Tooltip with pointer-events-none (NEVER steals mouse focus or flickers) */}
        <div
          className={`pointer-events-none absolute bottom-4 left-4 right-4 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-3 backdrop-blur-md px-3.5 py-2 text-text-primary shadow-raised text-caption flex items-center justify-between transition-all duration-200 ${
            hoveredShot ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                hoveredShot?.made ? "bg-success" : "bg-danger"
              }`}
            />
            <span className="font-bold">
              {hoveredShot?.made
                ? language === "es"
                  ? "Anotado"
                  : "Made"
                : language === "es"
                ? "Fallado"
                : "Missed"}
            </span>
            <span className="text-text-muted">•</span>
            <span className="text-text-muted font-medium">
              {hoveredShot?.shot_zone_basic || hoveredShot?.action_type || (language === "es" ? "Tiro de campo" : "Field goal")}
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono font-bold text-accent">
            <Icon name="precision" className="h-3.5 w-3.5 text-accent" />
            <span>{hoveredShot?.shot_distance ? `${hoveredShot.shot_distance} ft` : "—"}</span>
          </div>
        </div>
      </div>

      {/* Screen-reader accessible summary table */}
      <table className="sr-only-table">
        <caption>{language === "es" ? `Resumen de tiro de ${playerName} (${seasonLabel})` : `${playerName} shooting summary (${seasonLabel})`}</caption>
        <thead>
          <tr>
            <th>{language === "es" ? "Zona" : "Zone"}</th>
            <th>{language === "es" ? "Anotados" : "Made"}</th>
            <th>{language === "es" ? "Intentos" : "Attempts"}</th>
            <th>FG%</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{language === "es" ? "Global" : "Overall"}</td>
            <td>{totalMakes}</td>
            <td>{totalAttempts}</td>
            <td>{fgPct}%</td>
          </tr>
          <tr>
            <td>{language === "es" ? "Triples" : "3-Point"}</td>
            <td>{threeMakes}</td>
            <td>{threeShots.length}</td>
            <td>{threePct}%</td>
          </tr>
          <tr>
            <td>{language === "es" ? "Aro" : "Rim"}</td>
            <td>{rimMakes}</td>
            <td>{rimShots.length}</td>
            <td>{rimPct}%</td>
          </tr>
        </tbody>
      </table>

      {/* Legend Footer */}
      <div className="flex items-center justify-center gap-6 text-caption font-semibold text-text-secondary border-t border-border-subtle pt-3">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-success border border-[var(--surface-1)] shadow-soft" aria-hidden />
          <span>{language === "es" ? "Tiro Anotado (Made)" : "Field Goal Made"}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Icon name="close" className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
          <span>{language === "es" ? "Tiro Fallado (Missed)" : "Field Goal Missed"}</span>
        </div>
      </div>

    </div>
  );
}
