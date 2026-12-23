import { API_BASE, getJson } from "./client";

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
