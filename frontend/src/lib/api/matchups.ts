import { API_BASE, getJson } from "./client";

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
