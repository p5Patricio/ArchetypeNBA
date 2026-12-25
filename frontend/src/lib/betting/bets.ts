import type { PaperBetItem } from "@/lib/api";
import { dayKey, line as formatLine } from "./format";

/** The strategy every season figure is read from: always one unit per bet. */
export const REFERENCE_STRATEGY = "flat";
/** Forward test with its own model; never added to the others. */
export const LIVE_TEST_STRATEGY = "line_move";

const NICKNAMES: Record<string, string> = {
  ATL: "Hawks", BKN: "Nets", BOS: "Celtics", CHA: "Hornets", CHI: "Bulls", CLE: "Cavaliers", DAL: "Mavericks",
  DEN: "Nuggets", DET: "Pistons", GSW: "Warriors", HOU: "Rockets", IND: "Pacers", LAC: "Clippers", LAL: "Lakers",
  MEM: "Grizzlies", MIA: "Heat", MIL: "Bucks", MIN: "Timberwolves", NOP: "Pelicans", NYK: "Knicks", OKC: "Thunder",
  ORL: "Magic", PHI: "76ers", PHX: "Suns", POR: "Trail Blazers", SAC: "Kings", SAS: "Spurs", TOR: "Raptors",
  UTA: "Jazz", WAS: "Wizards",
};

/** Team nickname, or the abbreviation itself for a team we do not know. */
export function nickname(abbreviation: string): string {
  return NICKNAMES[abbreviation] ?? abbreviation;
}

/** One pick as a reader understands it, however many strategies placed it. */
export interface Selection {
  key: string;
  gameId: number;
  commenceTime: string;
  home: string;
  away: string;
  market: string;
  side: string;
  line: number | null;
  strategies: string[];
  bets: PaperBetItem[];
}

function selectionKey(bet: PaperBetItem): string {
  return [bet.game.id, bet.market, bet.side, bet.line ?? ""].join("|");
}

/** Groups the same pick placed by several strategies, ordered by tip-off. */
export function groupSelections(bets: PaperBetItem[]): Selection[] {
  const groups = new Map<string, Selection>();
  for (const bet of bets) {
    const key = selectionKey(bet);
    const group = groups.get(key) ?? {
      key,
      gameId: bet.game.id,
      commenceTime: bet.game.commence_time,
      home: bet.game.home_team,
      away: bet.game.away_team,
      market: bet.market,
      side: bet.side,
      line: bet.line ?? null,
      strategies: [],
      bets: [],
    };
    if (!group.strategies.includes(bet.strategy)) group.strategies.push(bet.strategy);
    group.bets.push(bet);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Date.parse(a.commenceTime) - Date.parse(b.commenceTime) || a.gameId - b.gameId);
}

export interface PickWords {
  wins: (team: string) => string;
  over: (points: string) => string;
  under: (points: string) => string;
}

type PickLike = { market: string; side: string; line?: number | null };

/** "OKC +5.5", "BOS gana", "Más de 221.5": what has to happen for the bet to win. */
export function pickName(pick: PickLike, home: string, away: string, words: PickWords): string {
  if (pick.side === "over" || pick.side === "under") {
    const points = pick.line == null ? "?" : formatLine(pick.line, false);
    return pick.side === "over" ? words.over(points) : words.under(points);
  }
  const team = pick.side === "home" ? home : away;
  if (pick.market === "h2h" || pick.line == null) return words.wins(team);
  return `${team} ${formatLine(pick.line, true)}`;
}

export interface GameDay {
  day: string;
  won: number;
  lost: number;
  push: number;
  net: number;
  bets: PaperBetItem[];
}

const SETTLED = new Set(["won", "lost", "push"]);

/**
 * Settled bets grouped by the date of the GAME, oldest first. `settled_at` is not used: results
 * are settled in batches, so one batch can hold weeks of games.
 */
export function gameDays(bets: PaperBetItem[]): GameDay[] {
  const days = new Map<string, GameDay>();
  for (const bet of bets) {
    if (!SETTLED.has(bet.status) || bet.profit_units == null) continue;
    const key = dayKey(bet.game.commence_time);
    const day = days.get(key) ?? { day: key, won: 0, lost: 0, push: 0, net: 0, bets: [] };
    day[bet.status as "won" | "lost" | "push"] += 1;
    day.net += bet.profit_units;
    day.bets.push(bet);
    days.set(key, day);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export interface SeasonStep {
  day: string;
  from: number;
  to: number;
  net: number;
}

/** Running balance: each game day goes from the previous balance to the new one. */
export function seasonSteps(days: GameDay[]): SeasonStep[] {
  let balance = 0;
  return days.map(({ day, net }) => {
    const from = balance;
    balance += net;
    return { day, from, to: balance, net };
  });
}

export function balanceOf(days: GameDay[]): number {
  return days.reduce((sum, day) => sum + day.net, 0);
}

export function settledCount(days: GameDay[]): number {
  return days.reduce((sum, day) => sum + day.won + day.lost + day.push, 0);
}
