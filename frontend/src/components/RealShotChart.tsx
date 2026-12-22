"use client";

import React, { useState } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

export interface ShotCoordinate {
  id: number;
  loc_x: number;
  loc_y: number;
  shot_made?: boolean;
  shot_made_flag?: boolean;
  shot_type?: string;
  shot_distance_ft?: number;
  action_type?: string;
  period?: number;
}

export interface ZoneEfficiency {
  zone_key: string;
  zone_name_es: string;
  zone_name_en: string;
  fgm: number;
  fga: number;
  fg_pct: number;
  league_avg_pct: number;
  diff_pct?: number;
  efficiency_diff?: number;
  status?: string;
  rating_tier?: string;
}

export interface RealShotChartData {
  player_id: number;
  player_name: string;
  season_label?: string;
  total_fga?: number;
  total_fgm?: number;
  total_shots_plotted?: number;
  total_made?: number;
  total_missed?: number;
  overall_fg_pct?: number;
  shots: ShotCoordinate[];
  zone_efficiencies: ZoneEfficiency[];
}

interface RealShotChartProps {
  data: RealShotChartData;
}

export const RealShotChart: React.FC<RealShotChartProps> = ({ data }) => {
  const { language } = usePreferences();
  const [filterMode, setFilterMode] = useState<"all" | "makes" | "misses" | "zones">("all");
  const [hoveredShot, setHoveredShot] = useState<ShotCoordinate | null>(null);
  const [hoveredZone, setHoveredZone] = useState<ZoneEfficiency | null>(null);

  const shotsList = data.shots || [];
  const zonesList = data.zone_efficiencies || [];

  const totalShots = data.total_shots_plotted ?? data.total_fga ?? shotsList.length;
  const totalMade = data.total_made ?? data.total_fgm ?? shotsList.filter((s) => s.shot_made || s.shot_made_flag).length;
  const totalMissed = data.total_missed ?? (totalShots - totalMade);
  const overallFgPct = data.overall_fg_pct ?? (totalShots > 0 ? (totalMade / totalShots) * 100 : 0);

  // NBA coordinates: loc_x is -250 to 250 (tenths of feet), loc_y is -50 to 420 (tenths of feet).
  const mapCoords = (loc_x: number, loc_y: number) => {
    const svg_x = loc_x + 250;
    const svg_y = loc_y + 50;
    return { x: svg_x, y: svg_y };
  };

  const isShotMade = (s: ShotCoordinate) => Boolean(s.shot_made ?? s.shot_made_flag);

  const filteredShots = shotsList.filter((s) => {
    const made = isShotMade(s);
    if (filterMode === "makes") return made;
    if (filterMode === "misses") return !made;
    return true;
  });

  const getTierStyle = (tierOrStatus?: string) => {
    switch (tierOrStatus) {
      case "elite":
      case "hot":
        return {
          barClass: "bg-success",
          badgeClass: "bg-success/10 text-success border border-success/30",
        };
      case "above_average":
        return {
          barClass: "bg-info",
          badgeClass: "bg-info/10 text-info border border-info/30",
        };
      case "average":
        return {
          barClass: "bg-warning",
          badgeClass: "bg-warning/10 text-warning border border-warning/30",
        };
      default:
        return {
          barClass: "bg-danger",
          badgeClass: "bg-danger/10 text-danger border border-danger/30",
        };
    }
  };

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-7 shadow-soft">
      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-border-subtle gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 text-caption font-black uppercase tracking-wider rounded-[var(--radius-md)] bg-info/10 text-info border border-info/30">
              NBA Official Spatial Coordinates
            </span>
            <span className="text-caption font-semibold text-text-secondary">
              {totalShots} {language === "es" ? "tiros registrados" : "shots plotted"}
            </span>
          </div>
          <h2 className="text-title font-black text-text-primary tracking-tight mt-1.5 flex items-center gap-2">
            <span>{data.player_name}</span>
            <span className="text-body font-semibold text-text-muted">({data.season_label || "2023-24"})</span>
          </h2>
        </div>

        {/* Filter Buttons */}
        <div className="flex items-center gap-1.5 bg-surface-2 p-1 rounded-[var(--radius-card)] border border-border-subtle" role="group" aria-label={language === "es" ? "Filtrar visualización" : "Filter view"}>
          <button
            type="button"
            aria-pressed={filterMode === "all"}
            onClick={() => setFilterMode("all")}
            className={`min-h-11 px-3 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-all ${
              filterMode === "all" ? "bg-surface-1 text-text-primary shadow-soft" : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {language === "es" ? "Todos" : "All"} ({totalShots})
          </button>
          <button
            type="button"
            aria-pressed={filterMode === "makes"}
            onClick={() => setFilterMode("makes")}
            className={`min-h-11 inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              filterMode === "makes" ? "bg-success text-[var(--text-inverse)] shadow-soft" : "text-success hover:text-success"
            }`}
          >
            <Icon name="statusOk" className="h-3.5 w-3.5" aria-hidden="true" />
            {language === "es" ? "Aciertos" : "Makes"} ({totalMade})
          </button>
          <button
            type="button"
            aria-pressed={filterMode === "misses"}
            onClick={() => setFilterMode("misses")}
            className={`min-h-11 inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              filterMode === "misses" ? "bg-danger text-[var(--text-inverse)] shadow-soft" : "text-danger hover:text-danger"
            }`}
          >
            <Icon name="statusNegative" className="h-3.5 w-3.5" aria-hidden="true" />
            {language === "es" ? "Fallos" : "Misses"} ({totalMissed})
          </button>
          <button
            type="button"
            aria-pressed={filterMode === "zones"}
            onClick={() => setFilterMode("zones")}
            className={`min-h-11 px-3 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              filterMode === "zones" ? "bg-info text-[var(--text-inverse)] shadow-soft" : "text-info hover:text-info"
            }`}
          >
            {language === "es" ? "Zonas" : "Zones"}
          </button>
        </div>
      </div>

      {/* Main Grid: Half Court Diagram + Zone Efficiency Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mt-6">
        {/* Half Court SVG Visualization (7 cols) */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center relative">
          <div className="w-full max-w-[460px] bg-surface-1 rounded-[var(--radius-xl)] p-4 border border-border-subtle shadow-soft relative">
            <svg
              viewBox="0 0 500 470"
              className="w-full h-auto select-none"
              role="img"
              aria-label={language === "es" ? `Mapa de tiros de ${data.player_name}: ${totalMade} aciertos y ${totalMissed} fallos` : `Shot chart for ${data.player_name}: ${totalMade} makes and ${totalMissed} misses`}
            >
              <title>{language === "es" ? `Mapa de tiros de ${data.player_name}` : `${data.player_name} shot chart`}</title>
              <defs>
                <pattern id="halfCourtGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                  <path d="M 30 0 L 0 0 0 30" fill="none" stroke="var(--border-subtle)" strokeWidth="0.8" />
                </pattern>
              </defs>

              {/* Court Floor with subtle grid */}
              <rect x="0" y="0" width="500" height="470" fill="var(--surface-2)" rx="16" />
              <rect x="0" y="0" width="500" height="470" fill="url(#halfCourtGrid)" rx="16" />
              <rect x="0" y="0" width="500" height="470" fill="none" stroke="var(--border-subtle)" strokeWidth="2" rx="16" />

              {/* Paint Key Box */}
              <rect x="170" y="0" width="160" height="190" fill="var(--surface-3)" stroke="var(--accent)" strokeWidth="1.8" />
              <rect x="190" y="0" width="120" height="190" fill="none" stroke="var(--accent)" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />

              {/* Free Throw Circle */}
              <circle cx="250" cy="190" r="60" fill="none" stroke="var(--accent)" strokeWidth="1.8" />
              <circle cx="250" cy="190" r="60" fill="none" stroke="var(--accent)" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />

              {/* Restricted Area Arc */}
              <path d="M 210 52.5 A 40 40 0 0 0 290 52.5" fill="none" stroke="var(--accent)" strokeWidth="1.8" />

              {/* Backboard & Hoop */}
              <line x1="220" y1="40" x2="280" y2="40" stroke="var(--text-primary)" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="250" cy="52.5" r="8" fill="var(--surface-2)" stroke="var(--accent)" strokeWidth="2.5" />
              <line x1="250" y1="40" x2="250" y2="44.5" stroke="var(--text-primary)" strokeWidth="2.5" />

              {/* Corner 3 Straight Lines */}
              <line x1="30" y1="0" x2="30" y2="140" stroke="var(--border-strong)" strokeWidth="2" />
              <line x1="470" y1="0" x2="470" y2="140" stroke="var(--border-strong)" strokeWidth="2" />

              {/* 3-Point Arc */}
              <path
                d="M 30 140 A 237.5 237.5 0 0 0 470 140"
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="2"
              />

              {/* Center Court Circle Top Arc */}
              <path d="M 190 470 A 60 60 0 0 1 310 470" fill="none" stroke="var(--border-strong)" strokeWidth="2" />

              {/* Individual Shot Points */}
              {filterMode !== "zones" &&
                filteredShots.map((shot) => {
                  const { x, y } = mapCoords(shot.loc_x, shot.loc_y);
                  const isHovered = hoveredShot?.id === shot.id;
                  const made = isShotMade(shot);
                  const shotLabel = `${made ? (language === "es" ? "Acierto" : "Made") : (language === "es" ? "Fallo" : "Missed")}${shot.action_type ? `, ${shot.action_type}` : ""}`;

                  return (
                    <g
                      key={shot.id}
                      className="cursor-pointer transition-all duration-150"
                      opacity={hoveredShot && !isHovered ? 0.35 : 0.9}
                      tabIndex={0}
                      role="img"
                      aria-label={shotLabel}
                      onClick={() => setHoveredShot(shot)}
                      onMouseEnter={() => setHoveredShot(shot)}
                      onMouseLeave={() => setHoveredShot(null)}
                      onFocus={() => setHoveredShot(shot)}
                      onBlur={() => setHoveredShot(null)}
                    >
                      <circle cx={x} cy={y} r={30} fill="transparent" pointerEvents="all" />
                      {made ? (
                        <circle
                          cx={x}
                          cy={y}
                          r={isHovered ? 7 : 4}
                          fill="var(--success)"
                          stroke="var(--surface-1)"
                          strokeWidth={1.5}
                          pointerEvents="none"
                        />
                      ) : (
                        <g pointerEvents="none">
                          <line
                            x1={x - (isHovered ? 5 : 3.5)}
                            y1={y - (isHovered ? 5 : 3.5)}
                            x2={x + (isHovered ? 5 : 3.5)}
                            y2={y + (isHovered ? 5 : 3.5)}
                            stroke="var(--danger)"
                            strokeWidth={isHovered ? 2.5 : 1.8}
                          />
                          <line
                            x1={x + (isHovered ? 5 : 3.5)}
                            y1={y - (isHovered ? 5 : 3.5)}
                            x2={x - (isHovered ? 5 : 3.5)}
                            y2={y + (isHovered ? 5 : 3.5)}
                            stroke="var(--danger)"
                            strokeWidth={isHovered ? 2.5 : 1.8}
                          />
                        </g>
                      )}
                    </g>
                  );
                })}
            </svg>

            {/* Hover Tooltip Overlay */}
            {hoveredShot && (
              <div className="absolute top-6 left-6 bg-surface-3 text-text-primary rounded-[var(--radius-lg)] p-3 shadow-raised text-caption max-w-[220px] pointer-events-none animate-in fade-in">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isShotMade(hoveredShot) ? "bg-success" : "bg-danger"
                    }`}
                  />
                  <span className="font-bold">
                    {isShotMade(hoveredShot)
                      ? language === "es" ? "Acierto" : "Made"
                      : language === "es" ? "Fallo" : "Missed"}
                  </span>
                </div>
                <div className="text-text-muted font-mono text-caption mt-1">
                  {hoveredShot.action_type || (language === "es" ? "Tiro de Campo" : "Field Goal")}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 6 Zone Efficiency Breakdown List (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
            <h3 className="text-caption font-extrabold text-text-primary uppercase tracking-wider">
              {language === "es" ? "Eficiencia por Zonas vs Promedio NBA" : "Zone Efficiency vs League Avg"}
            </h3>
            <span className="text-caption font-black text-success font-mono">
              FG% {overallFgPct.toFixed(1)}%
            </span>
          </div>

          <div className="space-y-2.5">
            {zonesList.map((zone) => {
              const diffVal = zone.diff_pct ?? zone.efficiency_diff ?? 0;
              const diffSign = diffVal >= 0 ? "+" : "";
              const tierStyle = getTierStyle(zone.status || zone.rating_tier);
              const fgPct = zone.fg_pct ?? 0;
              const leagueAvg = zone.league_avg_pct ?? 0;
              const isZoneActive = hoveredZone?.zone_key === zone.zone_key;

              return (
                <div
                  key={zone.zone_key}
                  tabIndex={0}
                  onClick={() => setHoveredZone(zone)}
                  onMouseEnter={() => setHoveredZone(zone)}
                  onMouseLeave={() => setHoveredZone(null)}
                  onFocus={() => setHoveredZone(zone)}
                  onBlur={() => setHoveredZone(null)}
                  className={`bg-surface-2 border rounded-[var(--radius-card)] p-3 transition-colors ${
                    isZoneActive ? "border-accent ring-1 ring-accent/40" : "border-border-subtle"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-caption font-bold text-text-primary">
                        {language === "es" ? zone.zone_name_es : zone.zone_name_en}
                      </div>
                      <div className="text-caption text-text-secondary font-mono mt-0.5">
                        {zone.fgm} / {zone.fga} FGA ({fgPct.toFixed(1)}%)
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-caption font-black font-mono px-2 py-0.5 rounded-full ${tierStyle.badgeClass}`}
                      >
                        {diffSign}
                        {diffVal.toFixed(1)}%
                      </span>
                      <div className="text-caption text-text-muted mt-0.5 font-medium">
                        {language === "es" ? "Media:" : "Avg:"} {leagueAvg.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  {/* Visual Progress Comparison Bar */}
                  <div className="w-full bg-surface-3 h-1.5 rounded-full overflow-hidden mt-2.5 relative">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-500 ${tierStyle.barClass}`}
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(fgPct, 100)) / 100})`,
                      }}
                    />
                    {/* League Average Marker */}
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-[var(--border-strong)] opacity-90 rounded-full"
                      style={{ left: `${Math.min(leagueAvg, 100)}%` }}
                      title={`${language === "es" ? "Media NBA" : "League Avg"}: ${leagueAvg}%`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Screen-reader accessible summary table */}
      <table className="sr-only-table">
        <caption>{language === "es" ? `Eficiencia por zona de ${data.player_name}` : `${data.player_name} zone efficiency`}</caption>
        <thead>
          <tr>
            <th>{language === "es" ? "Zona" : "Zone"}</th>
            <th>FGM/FGA</th>
            <th>FG%</th>
            <th>{language === "es" ? "Media NBA" : "League Avg"}</th>
          </tr>
        </thead>
        <tbody>
          {zonesList.map((zone) => (
            <tr key={`sr-${zone.zone_key}`}>
              <td>{language === "es" ? zone.zone_name_es : zone.zone_name_en}</td>
              <td>{zone.fgm}/{zone.fga}</td>
              <td>{(zone.fg_pct ?? 0).toFixed(1)}%</td>
              <td>{(zone.league_avg_pct ?? 0).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
