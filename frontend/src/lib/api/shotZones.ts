import { API_BASE, getJson } from "./client";

// ----------------------------------------------------------------------------
// Parallel Coordinates Shot Zones API
// ----------------------------------------------------------------------------

export interface ZoneMetric {
  fgm: number;
  fga: number;
  pct: number;
  score: number;
  rank_score: number;
  rank_pct: number;
  pctile_score: number;
  pctile_pct: number;
}

export interface PlayerZones {
  paint: ZoneMetric;
  mid: ZoneMetric;
  ft: ZoneMetric;
  three: ZoneMetric;
}

export interface ParallelPlayerItem {
  id: number;
  name: string;
  team: string;
  headshot_url: string;
  minutes: number;
  gp: number;
  pts: number;
  zones: PlayerZones;
}

export interface LeagueAverageZone {
  avg_pct: number;
  median_pct: number;
  avg_fgm: number;
  avg_fga: number;
}

export interface LeagueAveragesMap {
  paint: LeagueAverageZone;
  mid: LeagueAverageZone;
  ft: LeagueAverageZone;
  three: LeagueAverageZone;
}

export interface ShotZonePreset {
  id: string;
  title: string;
  subtitle: string;
  player_ids: number[];
}

export interface ParallelShotZonesResponse {
  season: string;
  total_players: number;
  league_averages: LeagueAveragesMap;
  players: ParallelPlayerItem[];
  presets: ShotZonePreset[];
}

export async function getParallelShotZones(
  season: string = "2023-24",
  playerIds?: number[],
  search?: string
): Promise<ParallelShotZonesResponse> {
  const params = new URLSearchParams();
  if (season) params.set("season", season);
  if (playerIds && playerIds.length > 0) params.set("player_ids", playerIds.join(","));
  if (search && search.trim()) params.set("search", search.trim());

  const url = `${API_BASE}/shot-zones/parallel?${params.toString()}`;
  return await getJson<ParallelShotZonesResponse>(url);
}

export async function getShotZonesPresets(): Promise<ShotZonePreset[]> {
  const url = `${API_BASE}/shot-zones/presets`;
  return await getJson<ShotZonePreset[]>(url);
}
