import { API_BASE, getJson } from "./client";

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

export async function getLeague(): Promise<LeagueResponse> {
  return getJson<LeagueResponse>(`${API_BASE}/league`);
}
