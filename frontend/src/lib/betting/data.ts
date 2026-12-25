import {
  getDashboardSummary,
  getLeague,
  getPaperBankroll,
  getPaperBets,
  getPaperSummary,
  getTodayProps,
  getWeek,
  type PaperBetItem,
} from "@/lib/api";
import { REFERENCE_STRATEGY } from "./bets";
import type { Resource } from "./useResource";

const PAGE = 200; // the API maximum

async function allBets(strategy: string): Promise<PaperBetItem[]> {
  const first = await getPaperBets({ strategy, limit: PAGE, offset: 0 });
  const offsets = Array.from({ length: Math.ceil(first.total / PAGE) - 1 }, (_, i) => (i + 1) * PAGE);
  const rest = await Promise.all(offsets.map((offset) => getPaperBets({ strategy, limit: PAGE, offset })));
  // A bet placed between two pages shifts the offsets, so the same row can arrive twice.
  return [...new Map([first, ...rest].flatMap((page) => page.bets).map((bet) => [bet.id, bet])).values()];
}

const byStrategy = new Map<string, Resource<PaperBetItem[]>>();

/** Every bet of one strategy, newest first. The object is stable per strategy. */
export function strategyBets(strategy: string): Resource<PaperBetItem[]> {
  let resource = byStrategy.get(strategy);
  if (!resource) {
    resource = { key: `bets:${strategy}`, load: () => allBets(strategy) };
    byStrategy.set(strategy, resource);
  }
  return resource;
}

export const referenceBets = strategyBets(REFERENCE_STRATEGY);
/** Latest bets of all strategies: today's picks, decided or not. */
export const recentBets: Resource<PaperBetItem[]> = {
  key: "bets:recent",
  load: async () => (await getPaperBets({ limit: PAGE, offset: 0 })).bets,
};
export const pendingBets: Resource<PaperBetItem[]> = {
  key: "bets:pending",
  load: async () => (await getPaperBets({ status: "pending", limit: PAGE, offset: 0 })).bets,
};
export const bankroll = { key: "bankroll", load: getPaperBankroll };
export const week = { key: "week", load: () => getWeek(7) };
export const league = { key: "league", load: getLeague };
export const dashboardSummary = { key: "summary", load: getDashboardSummary };
export const paperSummary = { key: "paper", load: getPaperSummary };
/** The stored analysis. Never asks for a new one: that spends API credits. */
export const storedProps = { key: "props", load: () => getTodayProps() };
