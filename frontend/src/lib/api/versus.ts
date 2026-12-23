import { API_BASE, getJson } from "./client";

// ============================================================================
// Versus & 1v1 Matchup Types & API
// ============================================================================

export type VersusSeasonOption = {
  season_id: number;
  season_label: string;
  team_abbreviation: string;
  gp: number;
  pts_pg: number;
  reb_pg: number;
  ast_pg: number;
  per?: number | null;
  bpm?: number | null;
  ts_pct?: number | null;
  is_best_season: boolean;
  peak_score: number;
};

export type VersusPlayerOption = {
  player_id: number;
  player_name: string;
  team_abbreviation: string;
  position?: string | null;
  height?: string | null;
  weight?: string | null;
  headshot_url: string;
  best_season_id: number;
  best_season_label: string;
  seasons: VersusSeasonOption[];
};

export type VersusAccolades = {
  championships: number;
  mvp_count: number;
  finals_mvp_count: number;
  dpoy_count: number;
  all_nba_count: number;
  all_star_count: number;
  scoring_titles: number;
  olympic_medals: string[];
  fiba_accolades: string[];
  is_hall_of_fame: boolean;
};

export type VersusPlayerStats = {
  gp: number;
  min_pg: number;
  pts_pg: number;
  reb_pg: number;
  ast_pg: number;
  stl_pg: number;
  blk_pg: number;
  fg3m_pg: number;
  fg_pct: number;
  fg3_pct: number;
  ft_pct: number;
  oreb_pg: number;
  dreb_pg: number;
  tov_pg: number;
  pf_pg: number;
  ts_pct?: number | null;
  usg_pct?: number | null;
  per?: number | null;
  bpm?: number | null;
  obpm?: number | null;
  dbpm?: number | null;
  vorp?: number | null;
  ws?: number | null;
  ws_per_48?: number | null;
};

export type VersusPlayerCard = {
  player_id: number;
  player_name: string;
  team_abbreviation: string;
  team_name?: string | null;
  position?: string | null;
  height?: string | null;
  height_cm?: number | null;
  weight?: string | null;
  weight_kg?: number | null;
  headshot_url: string;
  archetype_es: string;
  archetype_en: string;
  archetype_color: string;
  selected_season_id: number;
  selected_season_label: string;
  is_best_season: boolean;
  stats: VersusPlayerStats;
  accolades: VersusAccolades;
  available_seasons: VersusSeasonOption[];
};

export type VersusStatComparisonItem = {
  category_key: string;
  label_es: string;
  label_en: string;
  p1_value: number;
  p2_value: number;
  format_type: string;
  higher_is_better: boolean;
  leader: number;
  diff: number;
};

export type VersusDimensionRating = {
  key: string;
  name_es: string;
  name_en: string;
  description_es: string;
  description_en: string;
  p1_score: number;
  p2_score: number;
  advantage_player: number;
};

export type VersusSimulationResult = {
  p1_win_prob: number;
  p2_win_prob: number;
  projected_score_p1: number;
  projected_score_p2: number;
  predicted_winner_id: number;
  predicted_winner_name: string;
  dimensions: VersusDimensionRating[];
  tactical_summary_es: string;
  tactical_summary_en: string;
  key_advantages_p1: string[];
  key_advantages_p2: string[];
  series_best_of_7_winner: string;
  series_score: string;
};

export type VersusMatchupResponse = {
  player1: VersusPlayerCard;
  player2: VersusPlayerCard;
  stat_comparisons: VersusStatComparisonItem[];
  accolades_comparisons: VersusStatComparisonItem[];
  simulation: VersusSimulationResult;
};

export async function getVersusPlayers(): Promise<VersusPlayerOption[]> {
  return await getJson<VersusPlayerOption[]>(`${API_BASE}/versus/players`);
}

export async function getVersusMatchup(
  player1Id?: number,
  player1Name?: string,
  season1Id?: number,
  player2Id?: number,
  player2Name?: string,
  season2Id?: number
): Promise<VersusMatchupResponse> {
  const params = new URLSearchParams();
  if (player1Id !== undefined) params.set("player1_id", String(player1Id));
  if (player1Name) params.set("player1_name", player1Name);
  if (season1Id !== undefined) params.set("season1_id", String(season1Id));
  if (player2Id !== undefined) params.set("player2_id", String(player2Id));
  if (player2Name) params.set("player2_name", player2Name);
  if (season2Id !== undefined) params.set("season2_id", String(season2Id));

  return await getJson<VersusMatchupResponse>(`${API_BASE}/versus/matchup?${params.toString()}`);
}
