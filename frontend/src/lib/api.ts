const RAW_API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export const API_ORIGIN = RAW_API_BASE.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
export const API_BASE = `${API_ORIGIN}/api/v1`;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    let errMessage = `Error ${res.status}: ${res.statusText}`;
    try {
      const errObj = await res.json();
      if (errObj && errObj.detail) errMessage = errObj.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let errMessage = `Error ${res.status}: ${res.statusText}`;
    try {
      const errObj = await res.json();
      if (errObj && errObj.detail) errMessage = errObj.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}

export type HealthResponse = {
  status: string;
  db_connected: boolean;
};

export type DashboardSection<T> = {
  status: "ok" | "error" | "unavailable";
  reason?: string | null;
  data: T;
};

export type DashboardTeam = {
  id: number;
  name: string | null;
  abbreviation: string;
};

export type DashboardGame = {
  id: number;
  commence_time: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  home_team: DashboardTeam;
  away_team: DashboardTeam;
  champion_prediction: {
    model_id: number;
    model_name: string;
    model_version: string;
    home_prob: number;
    away_prob: number;
    projection: number | null;
    predicted_at: string | null;
  } | null;
  market: { home_prob: number; away_prob: number; book: string } | null;
};

export type DashboardBet = {
  id: number;
  strategy: string;
  game_id: number;
  commence_time: string;
  matchup: string;
  market: string;
  side: string;
  model_prob: number;
  line: number | null;
  price_taken: number;
  stake_units: number;
  book: string | null;
  placed_at: string | null;
};

export type DashboardStrategy = {
  strategy: string;
  bets: number;
  settled: number;
  pending: number;
  pnl_units: number | null;
  roi: number | null;
  avg_clv: number | null;
  bankroll: number | null;
};

export type DashboardSummaryResponse = {
  generated_at: string;
  games: DashboardSection<{ games: DashboardGame[] }>;
  betting: DashboardSection<{
    strategies: DashboardStrategy[];
    bankroll_series: Record<string, { settled_at: string; cumulative_profit_units: number; bankroll: number }[]>;
    pinnacle_clv: { n: number; mean: number | null; se: number | null };
    champion_skill: {
      model: string | null;
      games_compared: number;
      brier_model: number | null;
      brier_market: number | null;
      difference: number | null;
    };
    odds_api_credits: { remaining: number | null; source: string };
  }>;
  predictions: DashboardSection<{
    upcoming_bets: DashboardBet[];
    edges: { game_id: number; commence_time: string; matchup: string; side: string; model_prob: number; market_prob: number; edge: number }[];
  }>;
  models: DashboardSection<{
    min_games: number;
    champion: DashboardLeagueEntry | null;
    challengers: DashboardLeagueEntry[];
  }>;
  injuries: DashboardSection<{
    snapshot_id: number | null;
    snapshot_timestamp: string | null;
    fetched_at: string | null;
    age_seconds: number | null;
    teams: { team: string; counts: Record<string, number> }[];
    notable: { player: string; team: string; status: string; reason: string | null; matchup: string | null; game_date: string | null }[];
  }>;
  roster_moves: DashboardSection<{
    derived: boolean;
    previous_snapshot: string;
    latest_snapshot: string;
    events: { player_id: number; player: string; from_team: string | null; to_team: string | null; detected_on: string; label: string }[];
    related_news: DashboardNewsItem[];
  }>;
  news: DashboardSection<{
    fetched_at: string | null;
    items: DashboardNewsItem[];
    providers: Record<string, { status: string; reason?: string | null; count: number }>;
  }>;
  telegram: DashboardSection<{
    configured: boolean;
    last_attempt_at: string | null;
    last_sent_at: string | null;
    last_error: string | null;
    last_ok: boolean | null;
    reachable: boolean;
    reachability_error: string | null;
  }>;
  schedules: DashboardSection<{
    timers: {
      name: string;
      status: "ok" | "unavailable";
      reason: string | null;
      last_run: string | null;
      next_run: string | null;
      last_result: string | null;
      timer_active_state: string | null;
      service_active_state: string | null;
    }[];
    last_capture: { kind: string; captured_at: string | null; credits_spent: number | null; quotes_seen: number | null; quotes_inserted: number | null } | null;
  }>;
};

export type DashboardLeagueEntry = {
  model_id: number;
  label: string;
  role: string;
  predictions: number;
  final_games: number;
  days_live: number;
  paired_n: number | null;
  decision: string | null;
  gate_text: string | null;
  log_loss_gain: { mean: number; ci_low: number; ci_high: number } | null;
  last_evaluated_at: string | null;
};

export type DashboardNewsItem = {
  title: string | null;
  url: string | null;
  source: string | null;
  published_at: string | null;
  provider?: string | null;
  tags: string[];
};

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  return getJson<DashboardSummaryResponse>(`${API_BASE}/dashboard/summary`);
}

export type SeasonItem = {
  id: number;
  season_label: string;
  is_active: boolean;
  players_count: number;
};

export type Team = {
  id: number;
  abbreviation: string;
  full_name: string;
  city: string;
  conference: string;
  division: string;
  players: number;
};

export type TeamListItem = Team;

export type StatDelta = {
  stat: string;
  player_value: number;
  cluster_avg: number;
  diff: number;
  percent_diff: number;
};

export type RoleBreakdownItem = {
  cluster_id: number;
  role_name_es: string;
  role_name_en: string;
  percentage: number;
  color: string;
  description_es?: string;
  description_en?: string;
};

export type PlayerAnalysisResponse = {
  player_name: string;
  team?: string | null;
  cluster_id?: number | null;
  role_name?: string | null;
  role_breakdown?: RoleBreakdownItem[];
  comparison: StatDelta[];
  player_stats?: {
    pts?: number;
    reb?: number;
    ast?: number;
    stl?: number;
    blk?: number;
    fg3m?: number;
    fg_pct?: number;
    min?: number;
  };
  cluster_mean?: {
    pts?: number;
    reb?: number;
    ast?: number;
    stl?: number;
    blk?: number;
    fg3m?: number;
    fg_pct?: number;
    min?: number;
  };
};

export type PlayerProfileResponse = {
  player_id: number;
  full_name: string;
  team_id?: number | null;
  team_abbreviation?: string | null;
  team_name?: string | null;
  height?: string | null;
  weight?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  birthdate?: string | null;
  age?: number | null;
  position?: string | null;
  headshot_url?: string | null;
};

export type PlayerShot = {
  x: number;
  y: number;
  made: boolean;
  action_type?: string | null;
  shot_zone_basic?: string | null;
  shot_distance?: number | null;
};

export type PlayerShotsResponse = {
  season?: string;
  season_type?: string;
  player_name?: string;
  season_id?: number;
  attempts: number;
  makes: number;
  shots: PlayerShot[];
};

export type PlayerRadarsResponse = {
  player_name: string;
  seasons: Array<{
    season_id: number;
    season_label?: string | null;
    stats: Record<string, number>;
  }>;
};

export type PlayerGameLogsResponse = {
  player_name: string;
  season_id: number;
  games: Array<{
    game_id: string;
    game_date?: string | null;
    matchup?: string | null;
    wl?: string | null;
    min?: number | null;
    pts?: number | null;
    reb?: number | null;
    ast?: number | null;
    stl?: number | null;
    blk?: number | null;
  }>;
};

export type PlayerAdvancedStatsResponse = {
  player_name: string;
  season_id: number;
  per?: number | null;
  ts_pct?: number | null;
  usg_pct?: number | null;
  ws?: number | null;
  bpm?: number | null;
  vorp?: number | null;
};

export type SimilarPlayerItem = {
  player_id: number;
  player_name: string;
  similarity_score: number;
};

export type PlayerSimilaritiesResponse = {
  player_name: string;
  season_id: number;
  players: SimilarPlayerItem[];
};

export type PlayerListItem = {
  player_id: number;
  player_name: string;
  team_name?: string | null;
  team_abbreviation?: string | null;
  role_name?: string | null;
  archetype_name?: string | null;
  pts?: number;
  reb?: number;
  ast?: number;
  stl?: number;
  blk?: number;
  fg3m?: number;
  fg_pct?: number;
  min?: number;
  gp?: number;
  headshot_url?: string | null;
};

// --- API Methods ---

export async function getHealth() {
  return getJson<HealthResponse>(`${API_BASE}/health`);
}

export const checkHealth = getHealth;

export async function getSeasons() {
  return getJson<SeasonItem[]>(`${API_BASE}/seasons`);
}

export async function getTeams() {
  return getJson<Team[]>(`${API_BASE}/teams`);
}

export async function getPlayers(team?: string, seasonId?: number): Promise<PlayerListItem[]> {
  if (seasonId) {
    const qs = new URLSearchParams();
    if (team) qs.set("team", team);
    try {
      return await getJson<PlayerListItem[]>(
        `${API_BASE}/players/season/${seasonId}${qs.toString() ? `?${qs.toString()}` : ""}`
      );
    } catch (e) {
      console.warn("Failed fetching season players summary; returning an empty list:", e);
    }
  }

  // The name-only endpoint cannot produce PlayerListItem rows without inventing ids and stats.
  return [];
}

export async function getPlayerAnalysis(name: string, seasonId?: number): Promise<PlayerAnalysisResponse> {
  const qs = new URLSearchParams();
  if (seasonId) qs.set("season_id", String(seasonId));
  const res = await getJson<PlayerAnalysisResponse>(
    `${API_BASE}/player/${encodeURIComponent(name)}/analysis${qs.toString() ? `?${qs.toString()}` : ""}`,
  );

  const roles: Record<number, string> = {
    0: "Primary Ball Handler & Creator",
    1: "3&D Perimeter Specialist",
    2: "Rim Protector & Rolling Big",
    3: "Versatile Wing / Playmaker",
    4: "Unicorn & Hub Center",
  };
  const roleName =
    res.role_name ||
    (typeof res.cluster_id === "number" && roles[res.cluster_id]
      ? roles[res.cluster_id]
      : null);

  return {
    ...res,
    role_name: roleName,
  };
}

export async function getPlayerProfile(name: string): Promise<PlayerProfileResponse | null> {
  try {
    return await getJson<PlayerProfileResponse>(`${API_BASE}/player/${encodeURIComponent(name)}/profile`);
  } catch {
    return null;
  }
}

export async function getPlayerAdvancedStats(
  name: string,
  seasonId: number,
): Promise<PlayerAdvancedStatsResponse | null> {
  try {
    return await getJson<PlayerAdvancedStatsResponse>(`${API_BASE}/player/${encodeURIComponent(name)}/advanced?season_id=${seasonId}`);
  } catch {
    return null;
  }
}

export const getPlayerAdvanced = getPlayerAdvancedStats;

export async function getPlayerSimilarities(name: string, seasonId: number) {
  try {
    return await getJson<PlayerSimilaritiesResponse>(`${API_BASE}/player/${encodeURIComponent(name)}/similar?season_id=${seasonId}`);
  } catch {
    return {
      player_name: name,
      season_id: seasonId,
      players: [],
    };
  }
}

export const getPlayerSimilar = getPlayerSimilarities;

export type HOFPlayerItem = {
  player_id: number;
  player_name: string;
  status: "inducted" | "active_lock" | "active_high" | "active_contender" | "active_rising";
  induction_year?: number | null;
  hof_probability: number;
  primary_archetype: string;
  career_span: string;
  team_abbreviation: string;
  headshot_url: string;
  nba_championships: number;
  mvp_count: number;
  finals_mvp_count: number;
  all_star_count: number;
  all_nba_count: number;
  dpoy_count: number;
  olympic_medals: string[];
  fiba_accolades: string[];
  ncaa_accolades: string[];
  career_ppg: number;
  career_rpg: number;
  career_apg: number;
  peak_per: number;
  peak_bpm: number;
  tactical_summary: string;
  tactical_summary_en: string;
};

export async function getHallOfFame(statusFilter?: string): Promise<HOFPlayerItem[]> {
  const qs = new URLSearchParams();
  if (statusFilter && statusFilter !== "all") qs.set("status_filter", statusFilter);
  return getJson<HOFPlayerItem[]>(`${API_BASE}/hall-of-fame${qs.toString() ? `?${qs.toString()}` : ""}`);
}

export async function getPlayerShots(name: string, seasonId: number): Promise<PlayerShotsResponse | null> {
  try {
    return await getJson<PlayerShotsResponse>(
      `${API_BASE}/player/${encodeURIComponent(name)}/shots?season_id=${seasonId}`
    );
  } catch {
    return null;
  }
}

export type GalaxyPlayerPoint = {
  player_id: number;
  player_name: string;
  team_abbreviation: string;
  cluster_id: number;
  role_name_es: string;
  role_name_en: string;
  color: string;
  x: number;
  y: number;
  ppg: number;
  rpg: number;
  apg: number;
  fg3m: number;
  mpg: number;
  headshot_url: string;
  primary_percentage: number;
};

export async function getGalaxyMap(seasonId: number = 1): Promise<GalaxyPlayerPoint[]> {
  try {
    return await getJson<GalaxyPlayerPoint[]>(`${API_BASE}/analytics/galaxy-map?season_id=${seasonId}`);
  } catch {
    return [];
  }
}

export type MoreyballMetricsResponse = {
  player_name: string;
  season_id: number;
  moreyball_index: number;
  moreyball_grade: string;
  rim_frequency: number;
  midrange_frequency: number;
  three_frequency: number;
  corner_three_rate: number;
  expected_points_per_shot: number;
  nba_avg_points_per_shot: number;
  shot_quality_index: number;
};

export async function getPlayerMoreyball(
  name: string,
  seasonId: number = 1,
): Promise<MoreyballMetricsResponse | null> {
  try {
    return await getJson<MoreyballMetricsResponse>(
      `${API_BASE}/player/${encodeURIComponent(name)}/moreyball?season_id=${seasonId}`
    );
  } catch {
    return null;
  }
}

export type HistoricalMatchItem = {
  player_name: string;
  season_label: string;
  similarity_score: number;
  role_name: string;
  ppg: number;
  rpg: number;
  apg: number;
  fg3m: number;
  fg_pct: number;
  headshot_url: string;
  is_hall_of_fame: boolean;
};

export type HistoricalMatchResponse = {
  player_name: string;
  current_season: string;
  matches: HistoricalMatchItem[];
};

export async function getHistoricalMatches(
  name: string,
  seasonId: number = 1,
): Promise<HistoricalMatchResponse | null> {
  try {
    return await getJson<HistoricalMatchResponse>(
      `${API_BASE}/player/${encodeURIComponent(name)}/historical-matches?season_id=${seasonId}`
    );
  } catch {
    return null;
  }
}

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

// ============================================================================
// Training Camp & Positional Analysis Types & API
// ============================================================================

export type DrillRecommendation = {
  id: string;
  name_es: string;
  name_en: string;
  category: string;
  stat_target: string;
  intensity: "standard" | "high" | "elite";
  sets_and_reps: string;
  description_es: string;
  description_en: string;
  projected_impact_es: string;
  projected_impact_en: string;
};

export type StatGapItem = {
  stat_key: string;
  label_es: string;
  label_en: string;
  player_value: number;
  position_avg: number;
  position_median: number;
  position_p75: number;
  diff: number;
  pct_diff: number;
  status: "elite" | "strength" | "average" | "weakness" | "critical_deficit";
  needs_training: boolean;
};

export type RoleFulfillment = {
  overall_score: number;
  letter_grade: string;
  grade_label_es: string;
  grade_label_en: string;
  verdict_es: string;
  verdict_en: string;
  key_strengths_es: string[];
  key_strengths_en: string[];
  primary_deficits_es: string[];
  primary_deficits_en: string[];
  projected_score: number;
  projected_grade: string;
};

export type TrainingRegimePlan = {
  regime_id: string;
  title_es: string;
  title_en: string;
  description_es: string;
  description_en: string;
  weekly_frequency: string;
  target_focus_es: string;
  target_focus_en: string;
  drills: DrillRecommendation[];
};

export type TrainingAnalysisResponse = {
  player_id: number;
  player_name: string;
  team_abbreviation: string;
  team_name: string;
  headshot_url: string;
  position: string;
  position_group: string;
  archetype_id: number;
  archetype_name_es: string;
  archetype_name_en: string;
  archetype_color: string;
  season_id: number;
  season_label: string;
  total_position_peers: number;
  current_stats: Record<string, number>;
  positional_benchmark: Record<string, number>;
  projected_stats: Record<string, number>;
  stat_gaps: StatGapItem[];
  role_fulfillment: RoleFulfillment;
  recommended_drills: DrillRecommendation[];
  training_regimes: TrainingRegimePlan[];
  radar_labels: string[];
  radar_player_values: number[];
  radar_benchmark_values: number[];
  radar_projected_values: number[];
};

export async function getTrainingAnalysis(
  playerName: string,
  seasonId?: number,
  intensity: string = "standard"
): Promise<TrainingAnalysisResponse> {
  const params = new URLSearchParams();
  params.set("player_name", playerName);
  if (seasonId !== undefined) params.set("season_id", String(seasonId));
  if (intensity) params.set("intensity", intensity);

  return await getJson<TrainingAnalysisResponse>(
    `${API_BASE}/training/analyze?${params.toString()}`
  );
}

export async function getDrillsCatalog(): Promise<DrillRecommendation[]> {
  return await getJson<DrillRecommendation[]>(`${API_BASE}/training/drills`);
}


// ============================================================================
// Phase 3: 1v1 Matchup Tracking Types & API Functions
// ============================================================================

export type MatchupBaseline = {
  pts_per_75: number;
  ast_per_75: number;
  tov_per_75: number;
  ts_pct: number;
  total_possessions: number;
  seasons: string[];
};

export type DefenderMatchupItem = {
  defender_id: number;
  defender_name: string;
  defender_headshot_url?: string | null;
  seasons: string[];
  partial_poss: number;
  matchup_min: number;
  player_pts: number;
  matchup_ast: number;
  matchup_tov: number;
  matchup_fgm: number;
  matchup_fga: number;
  matchup_fg_pct: number;
  matchup_fg3m: number;
  matchup_fg3a: number;
  matchup_fg3_pct: number;
  matchup_ftm: number;
  matchup_fta: number;
  pts_per_75: number;
  ast_per_75: number;
  tov_per_75: number;
  ts_pct: number;
  delta_pts: number;
  delta_ast: number;
  delta_tov: number;
  delta_ts_pct: number;
  classification: "kryptonite" | "mismatch_exploited" | "playmaker_trigger" | "neutral" | string;
  classification_label: string;
};

export type PlayerMatchupAnalysisResponse = {
  player_id: number;
  player_name: string;
  player_headshot_url?: string | null;
  seasons: string[];
  min_possessions: number;
  baseline: MatchupBaseline;
  top_stoppers: DefenderMatchupItem[];
  top_targets: DefenderMatchupItem[];
  matchups: DefenderMatchupItem[];
};

export async function fetchPlayerMatchups(
  playerId: number,
  seasons?: string[],
  minPossessions: number = 10
): Promise<PlayerMatchupAnalysisResponse> {
  const params = new URLSearchParams();
  params.set("min_possessions", String(minPossessions));
  if (seasons && seasons.length > 0) {
    seasons.forEach((s) => params.append("seasons", s));
  }
  return await getJson<PlayerMatchupAnalysisResponse>(
    `${API_BASE}/matchups/player/${playerId}?${params.toString()}`
  );
}

export async function searchPlayerMatchups(
  name: string,
  seasons?: string[],
  minPossessions: number = 10
): Promise<PlayerMatchupAnalysisResponse> {
  const params = new URLSearchParams();
  params.set("name", name);
  params.set("min_possessions", String(minPossessions));
  if (seasons && seasons.length > 0) {
    seasons.forEach((s) => params.append("seasons", s));
  }
  return await getJson<PlayerMatchupAnalysisResponse>(
    `${API_BASE}/matchups/search?${params.toString()}`
  );
}

export type TimelineEra = {
  id: string;
  name_es: string;
  name_en: string;
  year_range: string;
  summary_es: string;
  summary_en: string;
  color: string;
};

export type TimelineEvent = {
  id: string;
  year: int_or_number;
  exact_date?: string | null;
  era_id: string;
  category: "milestones" | "scandals_brawls" | "culture_rules" | "legendary_games" | "dynasties" | string;
  title_es: string;
  title_en: string;
  headline_es: string;
  headline_en: string;
  description_es: string;
  description_en: string;
  key_actors: string[];
  impact_summary_es: string;
  impact_summary_en: string;
  tags: string[];
  icon_type: "trophy" | "flame" | "shirt" | "sword" | "crown" | "scale" | string;
  severity?: "historic" | "controversy" | "fine" | "suspension" | "revolution" | string | null;
  trivia_es?: string | null;
  trivia_en?: string | null;
  media_badge?: string | null;
  image_url?: string | null;
  image_caption?: string | null;
  player_headshot?: string | null;
};

type int_or_number = number;

export type TimelineResponse = {
  eras: TimelineEra[];
  categories: { id: string; label_es: string; label_en: string }[];
  total_events: number;
  events: TimelineEvent[];
};

export async function getTimeline(
  category?: string,
  eraId?: string,
  query?: string
): Promise<TimelineResponse> {
  const params = new URLSearchParams();
  if (category && category !== "all") params.set("category", category);
  if (eraId && eraId !== "all") params.set("era_id", eraId);
  if (query && query.trim()) params.set("q", query.trim());

  const url = `${API_BASE}/timeline${params.toString() ? `?${params.toString()}` : ""}`;
  return await getJson<TimelineResponse>(url);
}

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

// ---------------------------------------------------------------------------
// NBA Player Props & +EV Predictions API
// ---------------------------------------------------------------------------

export interface PropItem {
  player_name: string;
  team: string;
  stat_type: string;
  line: number;
  over_odds: number;
  projected_mean: number;
  projected_median: number;
  projected_p10: number;
  projected_p90: number;
  prob_over: number;
  book_implied_prob: number;
  edge_pct: number;
  expected_value_pct: number;
  kelly_stake_pct: number;
  recommendation: string;
  risk_level: string;
  reasoning: string;
  // Absent on slates cached before these fields existed. edge_pct, expected_value_pct,
  // kelly_stake_pct and book_implied_prob refer to `side`; prob_over and over_odds do not.
  side?: "over" | "under";
  under_odds?: number | null;
  prob_under?: number | null;
  bookmaker?: string | null;
  devigged?: boolean;
  fair_prob?: number | null;
}

export interface TodayPropsResponse {
  date: string;
  ai_engine: string;
  odds_source: string;
  slate_summary: string;
  total_props: number;
  value_picks_count: number;
  items: PropItem[];
  injury_report?: {
    available: boolean;
    reason?: string | null;
  } | null;
  baselines_available?: boolean;
  stale?: boolean;
  generated_at?: string;
  age?: string;
  age_seconds?: number;
}

export async function getTodayProps(params?: {
  stat_type?: string;
  only_value?: boolean;
  refresh?: boolean;
}): Promise<TodayPropsResponse> {
  const query = new URLSearchParams();
  if (params?.stat_type) query.set("stat_type", params.stat_type);
  if (params?.only_value) query.set("only_value", "true");
  if (params?.refresh) query.set("refresh", "true");

  const qs = query.toString() ? `?${query.toString()}` : "";
  return getJson<TodayPropsResponse>(`${API_BASE}/props/today${qs}`);
}

export async function runPropsAnalysis(params?: {
  send_telegram?: boolean;
}): Promise<TodayPropsResponse> {
  const query = new URLSearchParams();
  if (params?.send_telegram) query.set("send_telegram", "true");
  const qs = query.toString() ? `?${query.toString()}` : "";
  return postJson<TodayPropsResponse>(`${API_BASE}/props/run-analysis${qs}`, {});
}

export interface ShutdownResponse {
  status: string;
  message: string;
}

export async function shutdownServices(): Promise<ShutdownResponse> {
  return postJson<ShutdownResponse>(`${API_BASE}/system/shutdown`, {});
}

// ============================================================================
// WP78: Model League & Paper Trading APIs
// ============================================================================

// Model League Types (from backend/app/api/v1/league.py)
export interface GainResponse {
  mean: number;
  ci_low?: number | null;
  ci_high?: number | null;
  bound_low?: number | null;
  bound_high?: number | null;
}

export interface ChampionResponse {
  model_id: number;
  label: string;
  role: string;
  predictions: number;
  final_games: number;
  days_live?: number | null;
}

export interface ChallengerResponse {
  model_id: number;
  label: string;
  role: string;
  predictions: number;
  final_games: number;
  days_live?: number | null;
  paired_n: number;
  target_n: number;
  champion_log_loss?: number | null;
  challenger_log_loss?: number | null;
  log_loss_gain?: GainResponse | null;
  margin_nll_gain?: GainResponse | null;
  market_brier_gap?: number | null;
  gate_text: string;
  decision: string;
  last_decision?: string | null;
  last_evaluated_at?: string | null;
  last_reason?: string | null;
}

export interface RoleChangeResponse {
  at?: string | null;
  decision: string;
  model: string;
  reason: string;
}

export interface LeagueResponse {
  now: string;
  min_games: number;
  champion?: ChampionResponse | null;
  challengers: ChallengerResponse[];
  changes: RoleChangeResponse[];
  last_proposal?: string | null;
  last_proposal_summary?: string | null;
}

// Paper Trading Types (from backend/app/api/v1/paper.py)
export interface StrategySummary {
  strategy: string;
  bets: number;
  settled: number;
  pending: number;
  win_rate?: number | null;
  pnl_units: number;
  roi?: number | null;
  bankroll: number;
  avg_clv?: number | null;
  beat_close_rate?: number | null;
  clv_bets: number;
}

export interface PinnacleClvExclusionsResponse {
  total: number;
  no_closing_marker: number;
  no_pinnacle_quote: number;
  line_moved: number;
  one_sided_quote: number;
  closing_before_bet: number;
  unsupported_market: number;
}

export interface PinnacleClvSummaryResponse {
  games: number;
  mean_clv?: number | null;
  std_err?: number | null;
  t_stat?: number | null;
  std_dev?: number | null;
  bets_needed_1pct?: number | null;
  exclusions: PinnacleClvExclusionsResponse;
  late_bets?: number;
  late_games?: number;
  late_edge_at_entry?: number | null;
  same_book_avg_clv?: number | null;
  same_book_clv_bets: number;
}

export interface ChampionSkillResponse {
  model?: string | null;
  sharp_book?: string | null;
  games_compared: number;
  brier_model?: number | null;
  brier_market?: number | null;
  difference?: number | null;
}

export interface MarketSummary {
  market: string;
  bets: number;
  settled: number;
  roi?: number | null;
  avg_clv?: number | null;
}

export interface PropsShadowSummaryResponse {
  n: number;
  brier_model?: number | null;
  brier_book?: number | null;
  brier_diff?: number | null;
  brier_diff_ci_low?: number | null;
  brier_diff_ci_high?: number | null;
  log_loss_model?: number | null;
  log_loss_book?: number | null;
  log_loss_diff?: number | null;
  log_loss_diff_ci_low?: number | null;
  log_loss_diff_ci_high?: number | null;
  void_count: number;
  unmatched_name_count: number;
}

export interface PaperSummaryResponse {
  strategies: StrategySummary[];
  markets?: MarketSummary[] | null;
  pinnacle_clv: PinnacleClvSummaryResponse;
  champion_model?: string | null;
  brier: ChampionSkillResponse;
  props_shadow?: PropsShadowSummaryResponse | null;
}

export interface BetGameInfo {
  id: number;
  home_team: string;
  away_team: string;
  commence_time: string;
}

export interface PaperBetItem {
  id: number;
  game: BetGameInfo;
  market: string;
  side: string;
  line?: number | null;
  price_taken: number;
  stake_units: number;
  status: string;
  profit_units?: number | null;
  clv_pct?: number | null;
  book?: string | null;
  placed_at?: string | null;
  strategy: string;
}

export interface PaperBetsListResponse {
  total: number;
  bets: PaperBetItem[];
}

export interface BankrollPoint {
  settled_at: string;
  cumulative_profit_units: number;
  bankroll: number;
}

export interface PaperBankrollResponse {
  series: Record<string, BankrollPoint[]>;
}

// Client Functions
export async function getLeague(): Promise<LeagueResponse> {
  return getJson<LeagueResponse>(`${API_BASE}/league`);
}

export async function getPaperSummary(): Promise<PaperSummaryResponse> {
  return getJson<PaperSummaryResponse>(`${API_BASE}/paper/summary`);
}

export async function getPaperBets(params?: {
  strategy?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<PaperBetsListResponse> {
  const query = new URLSearchParams();
  if (params?.strategy && params.strategy !== "all") query.set("strategy", params.strategy);
  if (params?.status && params.status !== "all") query.set("status", params.status);
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.offset !== undefined) query.set("offset", String(params.offset));

  const qs = query.toString() ? `?${query.toString()}` : "";
  return getJson<PaperBetsListResponse>(`${API_BASE}/paper/bets${qs}`);
}

export async function getPaperBankroll(): Promise<PaperBankrollResponse> {
  return getJson<PaperBankrollResponse>(`${API_BASE}/paper/bankroll`);
}

// ---------------------------------------------------------------------------
// Week View (WP-W)
// ---------------------------------------------------------------------------

export interface TeamInjuryEntry {
  player_name: string;
  player_id?: number | null;
  status: string;
  reason?: string | null;
  availability_prob?: number | null;
  impact?: number | null;
}

export interface TeamInjuriesBlock {
  snapshot_timestamp?: string | null;
  stale: boolean;
  entries: TeamInjuryEntry[];
}

export interface TeamWeekView {
  id: number;
  name: string;
  abbreviation: string;
  city?: string | null;
  injuries: TeamInjuriesBlock;
}

export interface SideMarketView {
  side: "home" | "away";
  model_prob?: number | null;
  fair_prob?: number | null;
  edge?: number | null;
  best_price?: number | null;
  best_price_american?: number | null;
  best_book?: string | null;
  quote_age_minutes?: number | null;
  would_qualify: boolean;
  reason: string;
  ev?: number | null;
  p_blend?: number | null;
}

export interface ChampionPredictionView {
  model_id: number;
  model_name: string;
  model_version: string;
  p_home: number;
  p_away: number;
  projected_margin: number;
  sigma?: number | null;
}

export interface ChallengerPredictionView {
  model_id: number;
  model_name: string;
  model_version: string;
  p_home: number;
  p_away: number;
  projected_margin?: number | null;
}

export interface WeekGameItem {
  id: number;
  game_id: number;
  commence_time: string;
  commence_time_local: string;
  local_date: string;
  local_time: string;
  day_name: string;
  day_name_es: string;
  home_team: TeamWeekView;
  away_team: TeamWeekView;
  champion_prediction?: ChampionPredictionView | null;
  challenger_predictions: ChallengerPredictionView[];
  home_market: SideMarketView;
  away_market: SideMarketView;
  injury_snapshot_timestamp?: string | null;
  injury_snapshot_stale: boolean;
}

export async function getWeek(days = 7): Promise<WeekGameItem[]> {
  return getJson<WeekGameItem[]>(`${API_BASE}/week?days=${days}`);
}



