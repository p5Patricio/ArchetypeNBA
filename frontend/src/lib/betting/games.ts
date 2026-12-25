import type { DashboardGame, PaperBetItem, WeekGameItem } from "@/lib/api";
import { groupSelections, type Selection } from "./bets";
import { dayKey } from "./format";

export interface GameTeam {
  abbreviation: string;
  name: string | null;
}

/** One game as every page shows it, whatever endpoint knew about it first. */
export interface GameView {
  id: number;
  commenceTime: string;
  day: string;
  home: GameTeam;
  away: GameTeam;
  modelHome: number | null;
  marketHome: number | null;
  final: boolean;
  homeScore: number | null;
  awayScore: number | null;
  /** Prices, injuries and other models; only the week endpoint has them. */
  detail: WeekGameItem | null;
  selections: Selection[];
}

/**
 * Joins the week (probabilities, prices, injuries), today's scores and the bets. A game known only
 * from its bets is still listed, with its probabilities missing.
 */
export function buildGames(week: WeekGameItem[], scores: DashboardGame[], bets: PaperBetItem[]): GameView[] {
  const games = new Map<number, GameView>();
  for (const item of week) {
    games.set(item.id, {
      id: item.id,
      commenceTime: item.commence_time,
      day: dayKey(item.commence_time),
      home: { abbreviation: item.home_team.abbreviation, name: item.home_team.name },
      away: { abbreviation: item.away_team.abbreviation, name: item.away_team.name },
      modelHome: item.champion_prediction?.p_home ?? null,
      marketHome: item.home_market.fair_prob ?? null,
      final: false,
      homeScore: null,
      awayScore: null,
      detail: item,
      selections: [],
    });
  }
  for (const item of scores) {
    const known = games.get(item.id);
    games.set(item.id, {
      id: item.id,
      commenceTime: item.commence_time,
      day: dayKey(item.commence_time),
      home: item.home_team,
      away: item.away_team,
      detail: null,
      selections: [],
      ...known,
      modelHome: known?.modelHome ?? item.champion_prediction?.home_prob ?? null,
      marketHome: known?.marketHome ?? item.market?.home_prob ?? null,
      final: item.status === "final",
      homeScore: item.home_score,
      awayScore: item.away_score,
    });
  }
  for (const selection of groupSelections(bets)) {
    const known = games.get(selection.gameId);
    if (known) known.selections.push(selection);
    else {
      games.set(selection.gameId, {
        id: selection.gameId,
        commenceTime: selection.commenceTime,
        day: dayKey(selection.commenceTime),
        home: { abbreviation: selection.home, name: null },
        away: { abbreviation: selection.away, name: null },
        modelHome: null,
        marketHome: null,
        final: false,
        homeScore: null,
        awayScore: null,
        detail: null,
        selections: [selection],
      });
    }
  }
  return [...games.values()].sort((a, b) => Date.parse(a.commenceTime) - Date.parse(b.commenceTime) || a.id - b.id);
}

export interface Absence {
  player: string;
  team: string;
  status: string;
  /** Points the team is expected to lose, weighted by the chance of not playing. */
  points: number;
}

/** "Brunson, Jalen" -> "Jalen Brunson". */
export function playerName(reportName: string): string {
  const [last, first] = reportName.split(",").map((part) => part.trim());
  return first ? `${first} ${last}` : last;
}

/** Players likely to miss these games, the ones that cost their team most first. */
export function heaviestAbsences(games: GameView[], limit: number): Absence[] {
  return games
    .flatMap((game) => (game.detail ? [game.detail.home_team, game.detail.away_team] : []))
    .flatMap((team) =>
      team.injuries.entries.map((entry) => ({
        player: playerName(entry.player_name),
        team: team.abbreviation,
        status: entry.status,
        points: (entry.impact ?? 0) * (1 - (entry.availability_prob ?? 1)),
      })),
    )
    .filter((absence) => absence.points >= 0.05)
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}
