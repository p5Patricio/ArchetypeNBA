import type { PropItem } from "@/lib/api";
import { decimalFromAmerican } from "./format";

export const PROP_STATS = ["ALL", "POINTS", "REBOUNDS", "ASSISTS", "PRA"] as const;
export const PROP_SORTS = ["EV_DESC", "EDGE_DESC", "LINE_DESC"] as const;
export type PropStat = (typeof PROP_STATS)[number];
export type PropSort = (typeof PROP_SORTS)[number];

const CODE: Record<PropStat, string | null> = { ALL: null, POINTS: "PTS", REBOUNDS: "REB", ASSISTS: "AST", PRA: "PRA" };

export interface PropFilters {
  stat: PropStat;
  sort: PropSort;
  onlyValue: boolean;
  search: string;
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function filterProps(items: PropItem[], { stat, sort, onlyValue, search }: PropFilters): PropItem[] {
  const wanted = plain(search);
  const value = { EV_DESC: (i: PropItem) => i.expected_value_pct, EDGE_DESC: (i: PropItem) => i.edge_pct, LINE_DESC: (i: PropItem) => i.line }[sort];
  return items
    .filter((item) => !CODE[stat] || item.stat_type.toUpperCase() === CODE[stat])
    .filter((item) => !onlyValue || item.expected_value_pct > 0)
    .filter((item) => !wanted || plain(item.player_name).includes(wanted) || plain(item.team).includes(wanted))
    .sort((a, b) => value(b) - value(a));
}

/** Price and chances of the side the row is about; older stored analyses only know the over. */
export function propSide(item: PropItem): { under: boolean; price: number; model: number; book: number } {
  const under = item.side === "under";
  const odds = under && item.under_odds != null ? item.under_odds : item.over_odds;
  return { under, price: decimalFromAmerican(odds), model: under ? (item.prob_under ?? 1 - item.prob_over) : item.prob_over, book: item.book_implied_prob };
}

/** The filter a stored code such as "PTS" belongs to. */
export function statOf(code: string): PropStat | undefined {
  return PROP_STATS.find((stat) => CODE[stat] === code.toUpperCase());
}
