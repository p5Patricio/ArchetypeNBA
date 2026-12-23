import { API_BASE, getJson, postJson } from "./client";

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
