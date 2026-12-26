import { API_BASE, getJson } from "./client";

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
  /** Forward test with its own model, reported apart from the others. */
  live_test?: boolean;
}

export interface IntervalResponse {
  mean: number;
  ci_low: number;
  ci_high: number;
}

/** Live test of the line-move strategy (D-71). */
export interface LineMoveLiveTest {
  label: string;
  model?: string | null;
  bets: number;
  settled: number;
  pending: number;
  pnl_units: number;
  roi?: IntervalResponse | null;
  points_clv?: IntervalResponse | null;
  points_n: number;
  insufficient: boolean;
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
  line_move_live_test?: LineMoveLiveTest | null;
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
