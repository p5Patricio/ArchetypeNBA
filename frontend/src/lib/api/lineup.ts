import { API_BASE, getJson } from "./client";
import type { VersusSeasonOption } from "./versus";

// ============================================================================
// 5 vs 5 Fantasy Lineup Builder Types & API
// ============================================================================

export type LineupSlotRequest = {
  position: string; // "PG" | "SG" | "SF" | "PF" | "C"
  player_id: number;
  season_id?: number;
};

export type LineupTeamRequest = {
  team_name: string;
  slots: LineupSlotRequest[];
};

export type LineupSlotDetail = {
  position: string;
  player_id: number;
  player_name: string;
  headshot_url: string;
  position_raw: string;
  height_cm?: number;
  weight_kg?: number;
  team_abbreviation: string;
  season_id: number;
  season_label: string;
  is_best_season: boolean;
  archetype_id: number;
  archetype_name_es: string;
  archetype_name_en: string;
  archetype_color: string;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fg_pct: number;
  fg3_pct: number;
  ft_pct: number;
  ts_pct: number;
  per?: number;
  bpm?: number;
  available_seasons: VersusSeasonOption[];
};

export type LineupTeamMetrics = {
  ortg: number;
  drtg: number;
  net_rating: number;
  pace: number;
  spacing_score: number;
  playmaking_score: number;
  rebounding_score: number;
  perimeter_defense_score: number;
  rim_protection_score: number;
  chemistry_score: number;
  total_ppg: number;
  total_rpg: number;
  total_apg: number;
  total_rings: number;
  total_mvps: number;
  total_all_nba: number;
  synergy_strengths_es: string[];
  synergy_strengths_en: string[];
  synergy_weaknesses_es: string[];
  synergy_weaknesses_en: string[];
};

export type LineupTeamEvaluationResponse = {
  team_name: string;
  slots: LineupSlotDetail[];
  metrics: LineupTeamMetrics;
};

export type LineupPlayerBoxScore = {
  player_id: number;
  player_name: string;
  position: string;
  season_label: string;
  minutes: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  fg_pct: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  plus_minus: number;
};

export type MatchMomentumPoint = {
  minute: number;
  quarter: number;
  score_differential: number;
  possession_momentum: number;
  lead_team: number;
  event_highlight_es?: string;
  event_highlight_en?: string;
};

export type MatchMomentumTimelineData = {
  team1_name: string;
  team2_name: string;
  points: MatchMomentumPoint[];
  largest_lead_team1: number;
  largest_lead_team2: number;
  lead_changes: number;
  clutch_swing_minute: number;
};

export type Lineup5v5SimulationResponse = {
  team1_name: string;
  team2_name: string;
  team1_slots: LineupSlotDetail[];
  team2_slots: LineupSlotDetail[];
  team1_metrics: LineupTeamMetrics;
  team2_metrics: LineupTeamMetrics;
  team1_score: number;
  team2_score: number;
  team1_win_prob: number;
  team2_win_prob: number;
  quarter_scores_t1: number[];
  quarter_scores_t2: number[];
  game_mvp_name: string;
  game_mvp_stats: string;
  team1_boxscore: LineupPlayerBoxScore[];
  team2_boxscore: LineupPlayerBoxScore[];
  tactical_summary_es: string;
  tactical_summary_en: string;
  momentum_timeline?: MatchMomentumTimelineData;
};

export type ClassicPresetLineup = {
  id: string;
  name: string;
  year: string;
  era: string;
  description_es: string;
  description_en: string;
  slots: LineupSlotRequest[];
};

export async function getLineupPresets(): Promise<ClassicPresetLineup[]> {
  return await getJson<ClassicPresetLineup[]>(`${API_BASE}/lineup/presets`);
}

export async function evaluateLineup(req: LineupTeamRequest): Promise<LineupTeamEvaluationResponse> {
  const res = await fetch(`${API_BASE}/lineup/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    throw new Error(`Failed to evaluate lineup: ${res.statusText}`);
  }
  return await res.json();
}

export async function simulate5v5Matchup(
  team1: LineupTeamRequest,
  team2: LineupTeamRequest
): Promise<Lineup5v5SimulationResponse> {
  const res = await fetch(`${API_BASE}/lineup/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ team1, team2 }),
  });
  if (!res.ok) {
    throw new Error(`Failed to simulate 5v5 matchup: ${res.statusText}`);
  }
  return await res.json();
}
