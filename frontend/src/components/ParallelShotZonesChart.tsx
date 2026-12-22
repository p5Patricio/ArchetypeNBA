"use client";

import React, { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import {
  type ParallelPlayerItem,
  type LeagueAveragesMap,
  type ShotZonePreset,
} from "@/lib/api";
import { Icon } from "@/components/icons/registry";
import { Switch } from "@/components/ui/Switch";
import { usePreferences } from "@/context/PreferencesContext";

interface ParallelShotZonesChartProps {
  players: ParallelPlayerItem[];
  leagueAverages: LeagueAveragesMap;
  presets: ShotZonePreset[];
  currentSeason: string;
  onSeasonChange?: (season: string) => void;
}

const PLAYER_COLORS = [
  { stroke: "var(--chart-1)", fill: "color-mix(in srgb, var(--chart-1) 12%, transparent)", text: "text-[var(--chart-1)]", border: "border-[var(--chart-1)]/30" },
  { stroke: "var(--chart-2)", fill: "color-mix(in srgb, var(--chart-2) 12%, transparent)", text: "text-[var(--chart-2)]", border: "border-[var(--chart-2)]/30" },
  { stroke: "var(--chart-3)", fill: "color-mix(in srgb, var(--chart-3) 12%, transparent)", text: "text-[var(--chart-3)]", border: "border-[var(--chart-3)]/30" },
  { stroke: "var(--chart-4)", fill: "color-mix(in srgb, var(--chart-4) 12%, transparent)", text: "text-[var(--chart-4)]", border: "border-[var(--chart-4)]/30" },
  { stroke: "var(--chart-5)", fill: "color-mix(in srgb, var(--chart-5) 12%, transparent)", text: "text-[var(--chart-5)]", border: "border-[var(--chart-5)]/30" },
  { stroke: "var(--chart-6)", fill: "color-mix(in srgb, var(--chart-6) 12%, transparent)", text: "text-[var(--chart-6)]", border: "border-[var(--chart-6)]/30" },
  { stroke: "var(--chart-7)", fill: "color-mix(in srgb, var(--chart-7) 12%, transparent)", text: "text-[var(--chart-7)]", border: "border-[var(--chart-7)]/30" },
  { stroke: "var(--chart-8)", fill: "color-mix(in srgb, var(--chart-8) 12%, transparent)", text: "text-[var(--chart-8)]", border: "border-[var(--chart-8)]/30" },
];

export function ParallelShotZonesChart({
  players = [],
  presets = [],
  currentSeason = "2023-24",
  onSeasonChange,
}: ParallelShotZonesChartProps) {
  const { t } = usePreferences();
  const [metricMode, setMetricMode] = useState<"score" | "pct">("score");
  const [showCohort, setShowCohort] = useState<boolean>(true);
  const [showAverageLine, setShowAverageLine] = useState<boolean>(true);
  const [hoveredPlayerId, setHoveredPlayerId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);

  const zoneKeys = useMemo(
    () => [
      { key: "paint" as const, label: t("psz_zone_paint"), sub: t("psz_zone_paint_sub") },
      { key: "mid" as const, label: t("psz_zone_mid"), sub: t("psz_zone_mid_sub") },
      { key: "ft" as const, label: t("psz_zone_ft"), sub: t("psz_zone_ft_sub") },
      { key: "three" as const, label: t("psz_zone_three"), sub: t("psz_zone_three_sub") },
    ],
    [t],
  );

  const [selectedPlayerIds, setSelectedPlayerIds] = useState<number[]>(() => {
    const defaultIds = [201939, 203507];
    const present = defaultIds.filter((id) => players.some((p) => p.id === id));
    if (present.length > 0) return present;
    return players.slice(0, 2).map((p) => p.id);
  });

  const svgWidth = 920;
  const svgHeight = 540;
  const margin = { top: 60, right: 65, bottom: 45, left: 65 };
  const innerWidth = svgWidth - margin.left - margin.right;
  const innerHeight = svgHeight - margin.top - margin.bottom;

  const axisXPositions = useMemo(
    () => [0, 1, 2, 3].map((i) => margin.left + (innerWidth / 3) * i),
    [innerWidth, margin.left],
  );

  const selectedPlayersWithColor = useMemo(() => {
    return selectedPlayerIds
      .map((id, index) => {
        const player = players.find((p) => p.id === id);
        if (!player) return null;
        const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
        return { ...player, color };
      })
      .filter((p): p is ParallelPlayerItem & { color: (typeof PLAYER_COLORS)[number] } => p !== null);
  }, [selectedPlayerIds, players]);

  const filteredSearchList = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return players
      .filter(
        (p) =>
          !selectedPlayerIds.includes(p.id) &&
          (p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)),
      )
      .slice(0, 10);
  }, [searchQuery, players, selectedPlayerIds]);

  const getYForZone = useCallback(
    (player: ParallelPlayerItem, zoneKey: "paint" | "mid" | "ft" | "three") => {
      const zone = player.zones[zoneKey];
      const pctile = metricMode === "score" ? zone.pctile_score : zone.pctile_pct;
      const clamped = Math.max(0, Math.min(100, pctile));
      return margin.top + innerHeight * (1 - clamped / 100);
    },
    [innerHeight, margin.top, metricMode],
  );

  const generateSmoothPath = useCallback(
    (player: ParallelPlayerItem) => {
      const points = [
        { x: axisXPositions[0], y: getYForZone(player, "paint") },
        { x: axisXPositions[1], y: getYForZone(player, "mid") },
        { x: axisXPositions[2], y: getYForZone(player, "ft") },
        { x: axisXPositions[3], y: getYForZone(player, "three") },
      ];

      let path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const dx = p1.x - p0.x;
        path += ` C ${p0.x + dx * 0.45} ${p0.y}, ${p1.x - dx * 0.45} ${p1.y}, ${p1.x} ${p1.y}`;
      }
      return path;
    },
    [axisXPositions, getYForZone],
  );

  const cohortPaths = useMemo(() => {
    if (!showCohort) return [];
    return players.map((player) => ({
      id: player.id,
      name: player.name,
      d: generateSmoothPath(player),
    }));
  }, [players, showCohort, generateSmoothPath]);

  const addPlayer = (id: number) => {
    if (!selectedPlayerIds.includes(id)) {
      if (selectedPlayerIds.length >= 8) {
        setSelectedPlayerIds((prev) => [...prev.slice(1), id]);
      } else {
        setSelectedPlayerIds((prev) => [...prev, id]);
      }
    }
    setSearchQuery("");
    setIsSearchOpen(false);
  };

  const removePlayer = (id: number) => {
    setSelectedPlayerIds((prev) => prev.filter((pId) => pId !== id));
  };

  const applyPreset = (preset: ShotZonePreset) => {
    const valid = preset.player_ids.filter((id) => players.some((p) => p.id === id));
    if (valid.length > 0) {
      setSelectedPlayerIds(valid);
    }
  };

  const leagueAvgY = margin.top + innerHeight * 0.5;

  return (
    <div className="w-full space-y-6">
      <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-accent text-[var(--text-inverse)] shadow-soft shrink-0">
            <Icon name="goal" className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <h2 className="text-body sm:text-heading font-black tracking-tight text-text-primary flex items-center gap-2">
              {t("psz_title")}
              <span className="rounded-[var(--radius-sm)] border border-accent/30 bg-accent/10 px-2 py-0.5 text-caption font-extrabold text-accent">
                {t("psz_players_count").replace("{count}", String(players.length))}
              </span>
            </h2>
            <p className="text-caption font-medium text-text-secondary mt-0.5">
              {t("psz_subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onSeasonChange && (
            <div className="flex items-center gap-1.5 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1.5 text-caption">
              <label className="font-semibold text-text-secondary" htmlFor="parallel-season-select">{t("psz_season")}</label>
              <select
                id="parallel-season-select"
                value={currentSeason}
                onChange={(e) => onSeasonChange(e.target.value)}
                className="bg-transparent text-base md:text-caption font-bold text-text-primary cursor-pointer min-h-11"
              >
                <option value="2023-24">2023-24</option>
                <option value="2024-25">2024-25</option>
              </select>
            </div>
          )}

          <Switch
            checked={metricMode === "pct"}
            onCheckedChange={(checked) => setMetricMode(checked ? "pct" : "score")}
            aria-label={t("psz_metric_aria")}
            labelLeft={t("psz_metric_score")}
            labelRight={t("psz_metric_pct")}
            size="sm"
          />

          <Switch
            checked={showCohort}
            onCheckedChange={setShowCohort}
            aria-label={t("psz_toggle_cohort")}
            labelLeft={<Icon name="layers" className="h-3.5 w-3.5" aria-hidden />}
            labelRight={t("psz_toggle_cohort")}
            size="sm"
          />

          <Switch
            checked={showAverageLine}
            onCheckedChange={setShowAverageLine}
            aria-label={t("psz_toggle_avg")}
            labelLeft={<Icon name="filters" className="h-3.5 w-3.5" aria-hidden />}
            labelRight={t("psz_toggle_avg")}
            size="sm"
          />
        </div>
      </div>

      {presets.length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft space-y-2.5">
          <div className="flex items-center gap-1.5 text-caption font-mono font-bold uppercase tracking-wider text-text-secondary">
            <Icon name="hot" className="h-3.5 w-3.5 text-accent" aria-hidden />
            {t("psz_presets_label")}
          </div>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => {
              const isActive =
                preset.player_ids.length === selectedPlayerIds.length &&
                preset.player_ids.every((id) => selectedPlayerIds.includes(id));

              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => applyPreset(preset)}
                  className={`min-h-11 rounded-[var(--radius-lg)] px-3 py-1.5 text-caption font-bold transition-colors border ${
                    isActive
                      ? "bg-accent text-[var(--text-inverse)] border-accent/30 shadow-soft font-extrabold"
                      : "border-border-subtle bg-surface-1 hover:border-accent/30 hover:bg-accent/10 text-text-primary shadow-soft"
                  }`}
                  title={preset.subtitle}
                >
                  {preset.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <span className="text-caption font-bold text-text-muted mr-1">{t("psz_compare")}</span>
          {selectedPlayersWithColor.map((player) => (
            <div
              key={player.id}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-bold border transition-colors ${player.color.border} ${player.color.text}`}
              style={{ backgroundColor: player.color.fill }}
              onMouseEnter={() => setHoveredPlayerId(player.id)}
              onMouseLeave={() => setHoveredPlayerId(null)}
              onFocus={() => setHoveredPlayerId(player.id)}
              onBlur={() => setHoveredPlayerId(null)}
            >
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: player.color.stroke }}
                aria-hidden
              />
              <span className="text-text-primary font-black">{player.name}</span>
              <span className="text-caption font-bold text-text-secondary">({player.team})</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removePlayer(player.id);
                }}
                className="ml-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-surface-2 text-text-muted hover:text-danger transition-colors"
                aria-label={t("psz_remove").replace("{name}", player.name)}
              >
                <Icon name="close" className="h-3 w-3" aria-hidden />
              </button>
            </div>
          ))}

          {selectedPlayersWithColor.length === 0 && (
            <span className="text-caption text-text-muted italic">
              {t("psz_empty_selection")}
            </span>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <div className="relative flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3 py-1.5 focus-within:border-accent/30 focus-within:bg-surface-1 focus-within:ring-2 focus-within:ring-accent/50 transition-colors">
            <Icon name="search" className="h-4 w-4 text-text-muted shrink-0 mr-2" aria-hidden />
            <input
              type="search"
              aria-label={t("psz_search_aria")}
              placeholder={t("psz_search_placeholder")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => setIsSearchOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsSearchOpen(false);
                }
              }}
              className="w-full min-h-11 bg-transparent text-base md:text-caption font-medium text-text-primary placeholder:text-text-muted"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-text-muted hover:text-text-secondary"
                aria-label={t("psz_clear_search")}
              >
                <Icon name="close" className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>

          {isSearchOpen && filteredSearchList.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 max-h-60 overflow-y-auto rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 shadow-raised z-50 p-1 divide-y divide-border-subtle">
              {filteredSearchList.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addPlayer(p.id)}
                  className="w-full min-h-11 flex items-center justify-between px-3 py-2 text-left hover:bg-accent/10 rounded-[var(--radius-lg)] transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="relative w-7 h-7 rounded-full overflow-hidden bg-surface-2 border border-border-subtle shrink-0">
                      <Image
                        src={p.headshot_url}
                        alt={p.name}
                        fill
                        sizes="28px"
                        className="object-cover"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    </div>
                    <div>
                      <div className="text-caption font-bold text-text-primary group-hover:text-accent">
                        {p.name}
                      </div>
                      <div className="text-caption text-text-muted font-medium">
                        {p.team} • {p.pts.toFixed(1)} PTS • {p.gp} {t("psz_games_short")}
                      </div>
                    </div>
                  </div>
                  <span className="text-caption font-extrabold px-2 py-0.5 rounded-[var(--radius-sm)] bg-accent/10 text-accent border border-accent/30">
                    {t("psz_add")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft relative overflow-hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div>
            <h3 className="text-body font-black uppercase tracking-wider text-text-primary">
              {t("psz_chart_title")}
            </h3>
            <p className="text-caption font-medium text-text-secondary">
              {t("psz_chart_subtitle")}
            </p>
          </div>
          <div className="flex items-center gap-3 text-caption font-bold text-text-muted">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden /> {t("psz_top_legend")}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-surface-3" aria-hidden /> {t("psz_mid_legend")}
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto min-w-[720px] select-none"
            role="img"
            aria-label={t("psz_chart_aria")}
          >
            <title>{t("psz_chart_aria")}</title>
            <defs>
              <linearGradient id="lightAxisGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.45" />
                <stop offset="50%" stopColor="var(--border-strong)" stopOpacity="0.7" />
                <stop offset="100%" stopColor="var(--text-muted)" stopOpacity="0.4" />
              </linearGradient>

              {selectedPlayersWithColor.map((p) => (
                <filter key={`glow-${p.id}`} id={`glow-${p.id}`} x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="3" floodColor={p.color.stroke} floodOpacity="0.3" />
                </filter>
              ))}
            </defs>

            {zoneKeys.map((z, idx) => {
              const x = axisXPositions[idx];
              return (
                <g key={`axis-col-${z.key}`}>
                  <line
                    x1={x}
                    y1={margin.top}
                    x2={x}
                    y2={margin.top + innerHeight}
                    stroke="url(#lightAxisGrad)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />

                  <g transform={`translate(${x}, ${margin.top - 20})`}>
                    <rect
                      x="-55"
                      y="-16"
                      width="110"
                      height="26"
                      rx="13"
                      fill="var(--surface-2)"
                      stroke="var(--border-strong)"
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      y="1"
                      className="text-caption font-black fill-[var(--text-primary)] tracking-wide"
                    >
                      {z.label}
                    </text>
                  </g>

                  <text
                    x={x}
                    y={margin.top - 4}
                    textAnchor="middle"
                    className="text-caption font-black fill-[var(--accent)] tracking-wider"
                  >
                    {t("psz_rank1")}
                  </text>

                  <text
                    x={x}
                    y={margin.top + innerHeight + 16}
                    textAnchor="middle"
                    className="text-caption font-bold fill-[var(--text-muted)]"
                  >
                    {t("psz_rank300")}
                  </text>
                </g>
              );
            })}

            {showAverageLine && (
              <g>
                <line
                  x1={margin.left}
                  y1={leagueAvgY}
                  x2={margin.left + innerWidth}
                  y2={leagueAvgY}
                  stroke="var(--text-muted)"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                  strokeOpacity="0.75"
                />
                <rect
                  x={margin.left + innerWidth / 2 - 58}
                  y={leagueAvgY - 10}
                  width="116"
                  height="20"
                  rx="10"
                  fill="var(--surface-2)"
                  stroke="var(--border-strong)"
                  strokeWidth="1"
                />
                <text
                  x={margin.left + innerWidth / 2}
                  y={leagueAvgY + 4}
                  textAnchor="middle"
                  className="text-caption font-black fill-[var(--text-primary)] uppercase tracking-wider"
                >
                  {t("psz_league_avg")}
                </text>
              </g>
            )}

            {showCohort && (
              <g className="cohort-paths">
                {cohortPaths.map((item) => {
                  const isHovered = hoveredPlayerId === item.id;
                  if (selectedPlayerIds.includes(item.id)) return null;

                  return (
                    <path
                      key={`cohort-${item.id}`}
                      d={item.d}
                      fill="none"
                      stroke={isHovered ? "var(--accent)" : "var(--border-strong)"}
                      strokeWidth={isHovered ? "2.5" : "1"}
                      strokeOpacity={isHovered ? "0.9" : "0.35"}
                      className="transition-colors duration-150"
                      aria-hidden="true"
                      onMouseEnter={() => setHoveredPlayerId(item.id)}
                      onMouseLeave={() => setHoveredPlayerId(null)}
                    >
                      <title>{item.name}</title>
                    </path>
                  );
                })}
              </g>
            )}

            {selectedPlayersWithColor.map((player) => {
              const pathD = generateSmoothPath(player);
              const isHovered = hoveredPlayerId === player.id;

              return (
                <g key={`highlight-${player.id}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={player.color.stroke}
                    strokeWidth={isHovered ? "8" : "6"}
                    strokeOpacity="0.2"
                    strokeLinecap="round"
                  />

                  <path
                    d={pathD}
                    fill="none"
                    stroke={player.color.stroke}
                    strokeWidth={isHovered ? "4.5" : "3.5"}
                    strokeLinecap="round"
                    filter={`url(#glow-${player.id})`}
                    className="cursor-pointer transition-colors duration-200"
                    tabIndex={0}
                    role="img"
                    aria-label={player.name}
                    onMouseEnter={() => setHoveredPlayerId(player.id)}
                    onMouseLeave={() => setHoveredPlayerId(null)}
                    onFocus={() => setHoveredPlayerId(player.id)}
                    onBlur={() => setHoveredPlayerId(null)}
                  >
                    <title>{player.name}</title>
                  </path>

                  {zoneKeys.map((z) => {
                    const x = axisXPositions[zoneKeys.indexOf(z)];
                    const y = getYForZone(player, z.key);
                    const zoneData = player.zones[z.key];
                    const rank = metricMode === "score" ? zoneData.rank_score : zoneData.rank_pct;
                    const isTop1 = rank === 1;

                    return (
                      <g
                        key={`node-${player.id}-${z.key}`}
                        className="cursor-pointer"
                        tabIndex={0}
                        role="img"
                        aria-label={`${player.name} ${z.label} #${rank}`}
                        onClick={() => setHoveredPlayerId(player.id)}
                        onMouseEnter={() => setHoveredPlayerId(player.id)}
                        onMouseLeave={() => setHoveredPlayerId(null)}
                        onFocus={() => setHoveredPlayerId(player.id)}
                        onBlur={() => setHoveredPlayerId(null)}
                      >
                        <title>{`${player.name} - ${z.label}: #${rank}`}</title>
                        <circle cx={x} cy={y} r={22} fill="transparent" pointerEvents="all" />
                        <circle
                          cx={x}
                          cy={y}
                          r={isHovered ? "6" : "4.5"}
                          fill="var(--surface-1)"
                          stroke={player.color.stroke}
                          strokeWidth="2.5"
                          pointerEvents="none"
                          className="transition-colors duration-200"
                        />

                        {(isTop1 || isHovered) && (
                          <g transform={`translate(${x}, ${y - 14})`} aria-hidden>
                            <rect
                              x="-22"
                              y="-13"
                              width="44"
                              height="17"
                              rx="5"
                              fill={player.color.stroke}
                            />
                            <text
                              textAnchor="middle"
                              y="-1"
                              fill="var(--text-inverse)"
                              className="text-caption font-black"
                            >
                              {isTop1 ? t("psz_rank1") : `#${rank}`}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        <table className="sr-only-table">
          <caption>{t("psz_chart_title")}</caption>
          <thead>
            <tr>
              <th>Player</th>
              {zoneKeys.map((z) => (
                <th key={`sr-h-${z.key}`}>{z.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {selectedPlayersWithColor.map((player) => (
              <tr key={`sr-p-${player.id}`}>
                <td>{player.name}</td>
                {zoneKeys.map((z) => {
                  const zd = player.zones[z.key];
                  const rank = metricMode === "score" ? zd.rank_score : zd.rank_pct;
                  return (
                    <td key={`sr-c-${player.id}-${z.key}`}>
                      {zd.pct}% (#{rank})
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-wrap items-center justify-between text-caption font-medium text-text-secondary pt-3 border-t border-border-subtle">
          <div className="flex items-center gap-1.5">
            <Icon name="info" className="h-3.5 w-3.5 text-text-muted" aria-hidden />
            <span>
              {t("psz_axis_caption")} <strong>{t("psz_axis_caption_detail")}</strong>
            </span>
          </div>
          <div>
            {t("psz_data_caption")}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-body font-black tracking-tight text-text-primary flex items-center gap-2">
            <Icon name="achievement" className="h-4 w-4 text-accent" aria-hidden />
            {t("psz_detail_title").replace("{count}", String(selectedPlayersWithColor.length))}
          </h3>
          <span className="text-caption font-semibold text-text-secondary">
            {t("psz_detail_subtitle").replace("{season}", currentSeason)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {selectedPlayersWithColor.map((player) => {
            const isHovered = hoveredPlayerId === player.id;

            return (
              <div
                key={`card-${player.id}`}
                className={`rounded-[var(--radius-card)] border bg-surface-1 p-5 shadow-soft transition-colors duration-200 ${
                  isHovered
                    ? "border-accent/30 ring-2 ring-accent/50 shadow-soft"
                    : "border-border-subtle hover:border-border-subtle"
                }`}
                onMouseEnter={() => setHoveredPlayerId(player.id)}
                onMouseLeave={() => setHoveredPlayerId(null)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="relative w-12 h-12 rounded-[var(--radius-card)] overflow-hidden bg-surface-2 border-2 shrink-0"
                      style={{ borderColor: player.color.stroke }}
                    >
                      <Image
                        src={player.headshot_url}
                        alt={player.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: player.color.stroke }}
                          aria-hidden
                        />
                        <h4 className="text-body font-black text-text-primary leading-tight">
                          {player.name}
                        </h4>
                      </div>
                      <p className="text-caption text-text-secondary font-semibold mt-0.5">
                        {player.team} • {player.pts.toFixed(1)} PTS • {player.gp} {t("psz_games_short")}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removePlayer(player.id)}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-lg)] hover:bg-surface-2 text-text-muted hover:text-danger transition-colors"
                    aria-label={t("psz_remove_chart")}
                    title={t("psz_remove_chart")}
                  >
                    <Icon name="close" className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-border-subtle">
                  {zoneKeys.map((z) => {
                    const zd = player.zones[z.key];
                    const rank = metricMode === "score" ? zd.rank_score : zd.rank_pct;
                    const isTop1 = rank === 1;
                    const isTop10 = rank <= 10;
                    const isTop30 = rank <= 30;

                    return (
                      <div
                        key={`mini-${player.id}-${z.key}`}
                        className="rounded-[var(--radius-lg)] bg-surface-2 border border-border-subtle p-2 text-center"
                      >
                        <div className="text-caption font-bold text-text-muted truncate">
                          {z.label}
                        </div>
                        <div className="text-caption font-black text-text-primary mt-0.5">
                          {zd.pct}%
                        </div>
                        <div
                          className={`text-caption font-extrabold px-1.5 py-0.5 rounded-[var(--radius-sm)] mt-1 inline-block ${
                            isTop1
                              ? "bg-warning/10 text-warning border border-warning/30"
                              : isTop10
                              ? "bg-accent/10 text-accent border border-accent/30"
                              : isTop30
                              ? "bg-info/10 text-info border border-info/30"
                              : "bg-surface-2 text-text-secondary border border-border-subtle"
                          }`}
                        >
                          #{rank}
                        </div>
                        <div className="text-caption font-semibold text-text-muted mt-0.5">
                          {zd.fgm.toFixed(0)}/{zd.fga.toFixed(0)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
