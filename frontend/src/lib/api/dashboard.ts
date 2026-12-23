import { API_BASE, getJson } from "./client";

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
