"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { type GalaxyPlayerPoint } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { PlayerAvatar } from "./PlayerAvatar";
import { Icon } from "@/components/icons/registry";
import { Switch } from "@/components/ui/Switch";

function isLightHexBackground(background: string): boolean {
  const hex = background.replace("#", "").trim();
  const normalized = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return false;
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  const toLinear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.179;
}

function contrastTextClass(background: string): string {
  return isLightHexBackground(background)
    ? "text-[var(--text-inverse)] [[data-theme=light]_&]:text-[var(--text-primary)]"
    : "text-[var(--text-primary)] [[data-theme=light]_&]:text-[var(--text-inverse)]";
}

interface GalaxyMapProps {
  players: GalaxyPlayerPoint[];
  seasonLabel?: string;
  className?: string;
}

export function GalaxyMap({
  players = [],
  seasonLabel = "2023-24",
  className = "",
}: GalaxyMapProps) {
  const router = useRouter();
  const { language } = usePreferences();
  const [selectedCluster, setSelectedCluster] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [hoveredPlayer, setHoveredPlayer] = useState<GalaxyPlayerPoint | null>(null);
  const [pinnedPlayer, setPinnedPlayer] = useState<GalaxyPlayerPoint | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(640);
  const playerPickerId = useId();

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setCanvasWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Scale invisible hit radius by 1/scale so every star has >= 44px touch diameter at any viewport
  const hitRadius = Math.max(22, Math.round((22 * 1000) / Math.max(canvasWidth, 320)));

  // Deduplicate any potential duplicate players
  const uniquePlayers = useMemo(() => {
    const seen = new Set<number>();
    const list: GalaxyPlayerPoint[] = [];
    for (const p of players) {
      if (!seen.has(p.player_id)) {
        seen.add(p.player_id);
        list.push(p);
      }
    }
    return list;
  }, [players]);

  const filteredPlayers = useMemo(() => {
    return uniquePlayers.filter((p) => {
      if (selectedCluster !== null && p.cluster_id !== selectedCluster) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        p.player_name.toLowerCase().includes(q) ||
        p.team_abbreviation.toLowerCase().includes(q) ||
        p.role_name_es.toLowerCase().includes(q) ||
        p.role_name_en.toLowerCase().includes(q)
      );
    });
  }, [uniquePlayers, selectedCluster, searchQuery]);

  // Default active player for the right-side inspector panel
  const activeInspectorPlayer = useMemo(() => {
    if (hoveredPlayer) return hoveredPlayer;
    if (pinnedPlayer) return pinnedPlayer;
    if (filteredPlayers.length > 0) {
      return [...filteredPlayers].sort((a, b) => b.ppg - a.ppg)[0];
    }
    return null;
  }, [hoveredPlayer, pinnedPlayer, filteredPlayers]);

  const clusterMeta = [
    { id: 0, name_es: "Interior Facilitador", name_en: "Unicorn Big", color: "var(--chart-4)" },
    { id: 1, name_es: "POA Stopper", name_en: "POA Stopper", color: "var(--chart-3)" },
    { id: 2, name_es: "Rim Protector", name_en: "Rim Protector", color: "var(--chart-1)" },
    { id: 3, name_es: "Alero Conector", name_en: "Connecting Wing", color: "var(--chart-8)" },
    { id: 4, name_es: "Motor Heliocéntrico", name_en: "Heliocentric Scorer", color: "var(--chart-5)" },
    { id: 5, name_es: "3&D Sniper", name_en: "3&D Sniper", color: "var(--chart-7)" },
    { id: 6, name_es: "General de Piso", name_en: "Floor General", color: "var(--chart-2)" },
  ];

  // Map normalized coordinates [-90, 90] to SVG viewBox [0, 1000] x [0, 680]
  const mapSvgX = (x: number) => 500 + (x * 4.9);
  const mapSvgY = (y: number) => 340 - (y * 3.3);

  return (
    <div className={`rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-6 ${className}`}>
      
      {/* Header with Title, Live Search & Guide Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-[var(--radius-lg)] bg-accent/10 border border-accent/30 text-accent">
              <Icon name="sparkle" className="h-4 w-4" />
            </span>
            <h2 className="text-heading font-extrabold tracking-tight text-text-primary">
              {language === "es" ? "Mapa Galaxia Táctica UMAP (2D Manifold)" : "Tactical Galaxy Map (2D UMAP Manifold)"}
            </h2>
          </div>
          <p className="text-caption font-medium text-text-secondary mt-1">
            {language === "es"
              ? `Proyección a gran escala de ${uniquePlayers.length} jugadores en la temporada ${seasonLabel}. Pasa el cursor o haz clic en cualquier estrella para inspeccionar sus métricas.`
              : `Large-scale 2D manifold projection of ${uniquePlayers.length} NBA players in season ${seasonLabel}. Hover, focus, or click any star to inspect full analytics.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Guide Toggle */}
          <Switch
            checked={showGuide}
            onCheckedChange={setShowGuide}
            aria-label={language === "es" ? "Guía de Ejes" : "Axis Guide"}
            labelLeft={<Icon name="guide" className="h-3.5 w-3.5" />}
            labelRight={language === "es" ? "Guía de Ejes" : "Axis Guide"}
            size="sm"
          />

          {/* Live Search Input */}
          <form role="search" className="relative flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 px-3.5 py-1.5 w-full md:w-72 focus-within:border-accent/30 focus-within:bg-surface-1 transition-colors" onSubmit={(e) => e.preventDefault()}>
            <Icon name="search" className="h-3.5 w-3.5 text-text-muted mr-2 shrink-0" aria-hidden />
            <input
              type="search"
              aria-label={language === "es" ? "Buscar estrella en la galaxia" : "Search star in galaxy"}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === "es" ? "Buscar estrella en la galaxia..." : "Search star in galaxy..."}
              className="w-full min-h-11 bg-transparent text-base md:text-caption font-medium text-text-primary placeholder:text-text-muted"
            />
          </form>
        </div>
      </div>

      {/* Cluster Filter Buttons Bar */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={selectedCluster === null}
          onClick={() => setSelectedCluster(null)}
          className={`min-h-11 rounded-[var(--radius-lg)] px-3.5 py-1.5 text-caption font-bold transition-colors ${
            selectedCluster === null
              ? "bg-accent text-[var(--text-inverse)] shadow-soft"
              : "border border-border-subtle bg-surface-2 text-text-secondary hover:bg-surface-2"
          }`}
        >
          {language === "es" ? "Todos los Roles" : "All Roles"} ({uniquePlayers.length})
        </button>
        {clusterMeta.map((c) => {
          const isSelected = selectedCluster === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedCluster(isSelected ? null : c.id)}
              className={`min-h-11 flex items-center gap-1.5 rounded-[var(--radius-lg)] px-3 py-1.5 text-caption font-bold transition-colors border ${
                isSelected
                  ? "text-[var(--text-inverse)] shadow-soft"
                  : "bg-surface-2 text-text-primary hover:bg-surface-2 border-border-subtle"
              }`}
              style={{
                backgroundColor: isSelected ? c.color : undefined,
                borderColor: isSelected ? c.color : undefined,
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: isSelected ? "var(--text-inverse)" : c.color }}
              />
              <span>{language === "es" ? c.name_es : c.name_en}</span>
            </button>
          );
        })}
      </div>

      {/* Split Master-Detail Grid: Left Expansive Canvas (8 cols) + Right Inspector Card (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Side: Expansive Galaxy Map Canvas (8 cols) */}
        <div className="lg:col-span-8 xl:col-span-8 space-y-3">
          
          {/* Top Axis Label */}
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-4 py-1 text-caption font-bold text-accent shadow-soft">
              <Icon name="arrowUp" className="h-3.5 w-3.5 text-accent" />
              <span>{language === "es" ? "ALTO USO & CREACIÓN HELIOCÉNTRICA" : "HIGH USAGE & HELIOCENTRIC SCORING"}</span>
            </div>
          </div>

          {/* Horizontal Canvas with Left/Right labels */}
          <div className="flex items-center gap-2.5">
            
            {/* Left Axis Label */}
            <div className="hidden sm:flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-2.5 text-center shadow-soft max-w-[76px] shrink-0">
              <Icon name="arrowLeft" className="h-4 w-4 text-info mb-1" />
              <span className="text-caption font-black uppercase text-info leading-tight">
                {language === "es" ? "DOMINIO INTERIOR" : "INTERIOR RIM"}
              </span>
              <span className="text-caption font-semibold text-info mt-0.5">
                {language === "es" ? "Pivots & Aro" : "Bigs"}
              </span>
            </div>

            {/* SVG Galaxy Canvas (Grand 1000x680 ViewBox) */}
            <div ref={canvasWrapRef} className="relative flex-1 overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-2 shadow-raised min-h-[360px] sm:min-h-[580px]">
              <svg
                viewBox="0 0 1000 680"
                className="w-full h-auto select-none"
                role="img"
                aria-label={language === "es" ? `Mapa galaxia táctica con ${filteredPlayers.length} jugadores` : `Tactical galaxy map with ${filteredPlayers.length} players`}
              >
                <title>{language === "es" ? "Mapa Galaxia Táctica" : "Tactical Galaxy Map"}</title>
                <defs>
                  <radialGradient id="galaxyGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--surface-2)" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="var(--background)" stopOpacity="1" />
                  </radialGradient>
                </defs>

                <rect x="0" y="0" width="1000" height="680" fill="url(#galaxyGlow)" />

                {/* Quadrant Tint Overlays */}
                <rect x="500" y="0" width="500" height="340" fill="var(--accent)" fillOpacity="0.04" />
                <rect x="0" y="0" width="500" height="340" fill="var(--chart-4)" fillOpacity="0.04" />
                <rect x="0" y="340" width="500" height="340" fill="var(--info)" fillOpacity="0.04" />
                <rect x="500" y="340" width="500" height="340" fill="var(--chart-1)" fillOpacity="0.04" />

                {/* Coordinate Axes Cross */}
                <line x1="500" y1="20" x2="500" y2="660" stroke="var(--border-strong)" strokeWidth="1.2" strokeDasharray="5,5" />
                <line x1="20" y1="340" x2="980" y2="340" stroke="var(--border-strong)" strokeWidth="1.2" strokeDasharray="5,5" />

                {/* Concentric distance rings */}
                <circle cx="500" cy="340" r="170" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />
                <circle cx="500" cy="340" r="310" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />

                {/* Render Player Stars with unique keys */}
                {filteredPlayers.map((player, idx) => {
                  const cx = mapSvgX(player.x);
                  const cy = mapSvgY(player.y);
                  const isHovered = hoveredPlayer?.player_id === player.player_id;
                  const isPinned = pinnedPlayer?.player_id === player.player_id;
                  const isSearched =
                    searchQuery.trim().length > 1 &&
                    player.player_name.toLowerCase().includes(searchQuery.toLowerCase());

                  return (
                    <g
                      key={`${player.player_id}-${idx}`}
                      className="cursor-pointer"
                      tabIndex={0}
                      role="button"
                      aria-label={`${player.player_name}, ${player.team_abbreviation}, ${player.ppg.toFixed(1)} PPG`}
                      aria-pressed={isPinned}
                      onClick={() => setPinnedPlayer(player)}
                      onDoubleClick={() => router.push(`/player/${encodeURIComponent(player.player_name)}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPinnedPlayer(player);
                        }
                      }}
                      onMouseEnter={() => setHoveredPlayer(player)}
                      onMouseLeave={() => {
                        if (hoveredPlayer?.player_id === player.player_id) {
                          setHoveredPlayer(null);
                        }
                      }}
                      onFocus={() => setHoveredPlayer(player)}
                      onBlur={() => {
                        if (hoveredPlayer?.player_id === player.player_id) {
                          setHoveredPlayer(null);
                        }
                      }}
                    >
                      {/* Invisible hitbox scaled to viewport width for >=44px touch target */}
                      <circle cx={cx} cy={cy} r={hitRadius} fill="transparent" pointerEvents="all" />

                      {/* Clean Search Highlight Ring */}
                      {isSearched && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={11}
                          fill="none"
                          stroke="var(--warning)"
                          strokeWidth="2.5"
                          pointerEvents="none"
                        />
                      )}

                      {/* Outer Glow on Hover or Pin */}
                      {(isHovered || isPinned) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={14}
                          fill={player.color}
                          opacity="0.5"
                          pointerEvents="none"
                        />
                      )}

                      {/* Star Dot */}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHovered || isPinned ? 7 : isSearched ? 6 : 4.5}
                        fill={player.color}
                        stroke={isHovered || isPinned || isSearched ? "var(--text-inverse)" : "color-mix(in srgb, var(--text-inverse) 60%, transparent)"}
                        strokeWidth={isHovered || isPinned || isSearched ? 2 : 1}
                        pointerEvents="none"
                        className="transition-colors duration-150"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right Axis Label */}
            <div className="hidden sm:flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-2.5 text-center shadow-soft max-w-[76px] shrink-0">
              <Icon name="arrowRight" className="h-4 w-4 text-info mb-1" />
              <span className="text-caption font-black uppercase text-info leading-tight">
                {language === "es" ? "TRIPLES & ESPACIO" : "3-POINT SPACE"}
              </span>
              <span className="text-caption font-semibold text-info mt-0.5">
                {language === "es" ? "Perímetro" : "Shooters"}
              </span>
            </div>

          </div>

          {/* Bottom Axis Label */}
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-2 px-4 py-1 text-caption font-bold text-text-primary shadow-soft">
              <Icon name="arrowDown" className="h-3.5 w-3.5 text-text-secondary" />
              <span>{language === "es" ? "ROLES COMPLEMENTARIOS & ESPECIALISTAS (3&D / Conectores)" : "COMPLEMENTARY & DEFENSIVE SPECIALISTS (3&D / Connectors)"}</span>
            </div>
          </div>

          {/* Accessible Tap/Keyboard Player Selector Fallback */}
          {filteredPlayers.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3">
              <label htmlFor={playerPickerId} className="text-caption font-bold text-text-secondary shrink-0">
                {language === "es" ? "Seleccionar jugador (lista accesible):" : "Select player (accessible list):"}
              </label>
              <select
                id={playerPickerId}
                value={activeInspectorPlayer ? String(activeInspectorPlayer.player_id) : ""}
                onChange={(e) => {
                  const match = filteredPlayers.find((p) => String(p.player_id) === e.target.value);
                  if (match) setPinnedPlayer(match);
                }}
                className="w-full min-h-11 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-1 px-3 py-2 text-base md:text-caption font-semibold text-text-primary"
              >
                {[...filteredPlayers]
                  .sort((a, b) => b.ppg - a.ppg)
                  .slice(0, 60)
                  .map((p) => (
                    <option key={`opt-${p.player_id}`} value={String(p.player_id)}>
                      {p.player_name} ({p.team_abbreviation}) — {p.ppg.toFixed(1)} PPG
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Screen-reader accessible summary table */}
          <table className="sr-only-table">
            <caption>{language === "es" ? `Jugadores destacados en el Mapa Galaxia (${seasonLabel})` : `Top players in Galaxy Map (${seasonLabel})`}</caption>
            <thead>
              <tr>
                <th>{language === "es" ? "Jugador" : "Player"}</th>
                <th>{language === "es" ? "Equipo" : "Team"}</th>
                <th>{language === "es" ? "Rol" : "Role"}</th>
                <th>PPG</th>
              </tr>
            </thead>
            <tbody>
              {[...filteredPlayers]
                .sort((a, b) => b.ppg - a.ppg)
                .slice(0, 20)
                .map((p) => (
                  <tr key={`sr-g-${p.player_id}`}>
                    <td>{p.player_name}</td>
                    <td>{p.team_abbreviation}</td>
                    <td>{language === "es" ? p.role_name_es : p.role_name_en}</td>
                    <td>{p.ppg.toFixed(1)}</td>
                  </tr>
                ))}
            </tbody>
          </table>

        </div>

        {/* Right Side: Dedicated Player Scouting Inspector Panel (4 cols) */}
        <div className="lg:col-span-4 xl:col-span-4 space-y-4">
          <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-7 shadow-soft sticky top-24 space-y-6">
            
            <div className="flex items-center justify-between border-b border-border-subtle pb-3.5">
              <div className="flex items-center gap-1.5 text-caption font-extrabold uppercase tracking-wider text-text-secondary">
                <Icon name="userCheck" className="h-4 w-4 text-accent" />
                <span>{language === "es" ? "Inspector de Jugador" : "Player Inspector"}</span>
              </div>
              {activeInspectorPlayer && (
                <span
                  className={`rounded-full px-3 py-0.5 font-mono text-caption font-bold shadow-soft ${contrastTextClass(activeInspectorPlayer.color)}`}
                  style={{ backgroundColor: activeInspectorPlayer.color }}
                >
                  {language === "es" ? activeInspectorPlayer.role_name_es : activeInspectorPlayer.role_name_en}
                </span>
              )}
            </div>

            {activeInspectorPlayer ? (
              <div className="space-y-6">
                {/* Large Player Photo & Team Header */}
                <div className="flex items-center gap-4">
                  <PlayerAvatar
                    playerId={activeInspectorPlayer.player_id}
                    playerName={activeInspectorPlayer.player_name}
                    headshotUrl={activeInspectorPlayer.headshot_url}
                    size={96}
                    priority
                    className="border-2 border-border-subtle shadow-soft"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <span className="rounded-[var(--radius-sm)] bg-surface-2 px-2.5 py-0.5 font-mono text-caption font-bold text-text-primary">
                      {activeInspectorPlayer.team_abbreviation}
                    </span>
                    <h3 className="text-heading font-black tracking-tight text-text-primary leading-snug line-clamp-2">
                      {activeInspectorPlayer.player_name}
                    </h3>
                    <p className="text-caption font-semibold text-text-secondary">
                      {activeInspectorPlayer.mpg.toFixed(1)} MPG • {seasonLabel}
                    </p>
                  </div>
                </div>

                {/* KPI Metrics Grid */}
                <div className="grid grid-cols-2 gap-3 text-center text-caption">
                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3.5">
                    <span className="text-caption uppercase font-bold text-text-muted">
                      {language === "es" ? "Puntos (PPG)" : "Points (PPG)"}
                    </span>
                    <div className="font-mono text-title font-black text-text-primary mt-0.5">
                      {activeInspectorPlayer.ppg.toFixed(1)}
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3.5">
                    <span className="text-caption uppercase font-bold text-text-muted">
                      {language === "es" ? "Rebotes (RPG)" : "Rebounds (RPG)"}
                    </span>
                    <div className="font-mono text-title font-black text-text-primary mt-0.5">
                      {activeInspectorPlayer.rpg.toFixed(1)}
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3.5">
                    <span className="text-caption uppercase font-bold text-text-muted">
                      {language === "es" ? "Asistencias (APG)" : "Assists (APG)"}
                    </span>
                    <div className="font-mono text-title font-black text-text-primary mt-0.5">
                      {activeInspectorPlayer.apg.toFixed(1)}
                    </div>
                  </div>

                  <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-3.5">
                    <span className="text-caption uppercase font-bold text-text-muted">
                      {language === "es" ? "Triples (3PM)" : "3-Pointers (3PM)"}
                    </span>
                    <div className="font-mono text-title font-black text-accent mt-0.5">
                      {activeInspectorPlayer.fg3m.toFixed(1)}
                    </div>
                  </div>
                </div>

                {/* Soft Affinity Progress Meter */}
                <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-caption">
                    <span className="font-bold text-text-primary">
                      {language === "es" ? "Afinidad Táctica al Rol" : "Tactical Role Affinity"}
                    </span>
                    <span className="font-mono font-extrabold text-accent text-body">
                      {activeInspectorPlayer.primary_percentage}%
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-surface-3 shadow-inner">
                    <div
                      className="h-full w-full origin-left rounded-full transition-transform duration-500"
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, activeInspectorPlayer.primary_percentage / 100))})`,
                        backgroundColor: activeInspectorPlayer.color,
                      }}
                    />
                  </div>
                </div>

                {/* Direct Action Link to Player Scouting Lab */}
                <button
                  type="button"
                  onClick={() => router.push(`/player/${encodeURIComponent(activeInspectorPlayer.player_name)}`)}
                  className="w-full min-h-11 flex items-center justify-center gap-2 rounded-[var(--radius-card)] bg-accent py-3.5 text-caption font-bold text-[var(--text-inverse)] shadow-soft hover:bg-accent/90 transition-colors cursor-pointer"
                >
                  <span>{language === "es" ? "Abrir Scouting Lab Completo" : "Open Full Scouting Lab"}</span>
                  <Icon name="arrowRight" className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="py-16 text-center text-caption text-text-muted">
                {language === "es" ? "Pasa el cursor o haz clic en una estrella para ver sus datos" : "Hover, focus, or click any star to inspect"}
              </div>
            )}

          </div>
        </div>

      </div>

      {/* 4-Quadrant Tactical Navigation Guide */}
      {showGuide && (
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-5 space-y-3 transition-all">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-caption font-bold text-text-primary">
              <Icon name="guide" className="h-4 w-4 text-accent" />
              <span>{language === "es" ? "Guía Táctica de los 4 Cuadrantes Espaciales" : "4-Quadrant Tactical Orientation Guide"}</span>
            </div>
            <span className="text-caption font-mono font-semibold text-text-muted">PCA Vector Space</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-caption">
            
            {/* Quadrant 1: Top-Right */}
            <div className="rounded-[var(--radius-lg)] border border-accent/30 bg-surface-1 p-3.5 shadow-soft space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-accent">
                  {language === "es" ? "↗ Cuadrante I (Arriba-Derecha)" : "↗ Quadrant I (Top-Right)"}
                </span>
                <Icon name="energy" className="h-3.5 w-3.5 text-accent" />
              </div>
              <div className="font-bold text-text-primary">
                {language === "es" ? "Motores Heliocéntricos & Estrellas" : "Heliocentric Engines & Stars"}
              </div>
              <p className="text-caption text-text-secondary leading-tight">
                {language === "es"
                  ? "Alto volumen de tiro, uso estelar (USG% superior a 28%), generación de triples y creación de juego (Luka, SGA, Brunson, Mitchell)."
                  : "High shot volume, star usage (USG% above 28%), three-point creation, and primary playmaking (Luka, SGA, Brunson, Mitchell)."}
              </p>
            </div>

            {/* Quadrant 2: Top-Left */}
            <div className="rounded-[var(--radius-lg)] border border-accent/30 bg-surface-1 p-3.5 shadow-soft space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-accent">
                  {language === "es" ? "↖ Cuadrante II (Arriba-Izquierda)" : "↖ Quadrant II (Top-Left)"}
                </span>
                <Icon name="metric" className="h-3.5 w-3.5 text-accent" />
              </div>
              <div className="font-bold text-text-primary">
                {language === "es" ? "Unicornios & Interiores Creadores" : "Unicorns & Playmaking Bigs"}
              </div>
              <p className="text-caption text-text-secondary leading-tight">
                {language === "es"
                  ? "Pivots y aleros con impacto multidimensional: rebote de élite, facilitación desde el poste y juego hacia el aro (Giannis, Jokić, Sengun)."
                  : "Bigs and forwards with multi-dimensional impact: elite rebounding, post playmaking, and rim pressure (Giannis, Jokic, Sengun)."}
              </p>
            </div>

            {/* Quadrant 3: Bottom-Left */}
            <div className="rounded-[var(--radius-lg)] border border-info/30 bg-surface-1 p-3.5 shadow-soft space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-info">
                  {language === "es" ? "↙ Cuadrante III (Abajo-Izquierda)" : "↙ Quadrant III (Bottom-Left)"}
                </span>
                <Icon name="defense" className="h-3.5 w-3.5 text-info" />
              </div>
              <div className="font-bold text-text-primary">
                {language === "es" ? "Protectores de Aro Tradicionales" : "Traditional Rim Protectors"}
              </div>
              <p className="text-caption text-text-secondary leading-tight">
                {language === "es"
                  ? "Anclas de pintura puras: alta tasa de tapones y rebotes, finalización vertical de alley-oops y nulo tiro exterior (Gobert, Capela, Kessler)."
                  : "Pure paint anchors: high block and rebound rates, vertical lob finishing, and minimal perimeter volume (Gobert, Capela, Kessler)."}
              </p>
            </div>

            {/* Quadrant 4: Bottom-Right */}
            <div className="rounded-[var(--radius-lg)] border border-info/30 bg-surface-1 p-3.5 shadow-soft space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-info">
                  {language === "es" ? "↘ Cuadrante IV (Abajo-Derecha)" : "↘ Quadrant IV (Bottom-Right)"}
                </span>
                <Icon name="goal" className="h-3.5 w-3.5 text-info" />
              </div>
              <div className="font-bold text-text-primary">
                {language === "es" ? "Especialistas 3&D & Conectores" : "3&D Specialists & Connectors"}
              </div>
              <p className="text-caption text-text-secondary leading-tight">
                {language === "es"
                  ? "Roles complementarios de alta eficiencia: triples catch & shoot (más de 60% de sus tiros), defensa en el punto de ataque y rotaciones (Caruso, Dort, Grayson Allen)."
                  : "High-efficiency complementary roles: catch-and-shoot threes (60%+ of shots), point-of-attack defense, and rotations (Caruso, Dort, Grayson Allen)."}
              </p>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
