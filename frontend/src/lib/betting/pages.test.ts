import { describe, expect, it } from "vitest";
import type { PropItem, WeekGameItem } from "@/lib/api";
import { decimalFromAmerican } from "./format";
import { heaviestAbsences, playerName, type GameView } from "./games";
import { gateKey, verdictOf } from "./models";
import { filterProps, propSide, statOf } from "./props";

const gain = (bound_low: number, bound_high: number) => ({ mean: (bound_low + bound_high) / 2, bound_low, bound_high });

describe("verdictOf", () => {
  it("says nothing about quality before there are enough games", () => {
    expect(verdictOf({ paired_n: 20, target_n: 150, log_loss_gain: gain(0.1, 0.2) })).toBe("early");
  });
  it("uses the wide margin, not the 95% one", () => {
    expect(verdictOf({ paired_n: 369, target_n: 150, log_loss_gain: { ...gain(-0.002, 0.013), ci_low: 0.0009, ci_high: 0.01 } })).toBe("open");
    expect(verdictOf({ paired_n: 369, target_n: 150, log_loss_gain: gain(0.001, 0.013) })).toBe("clear");
    expect(verdictOf({ paired_n: 369, target_n: 150, log_loss_gain: gain(-0.02, -0.001) })).toBe("worse");
    expect(verdictOf({ paired_n: 369, target_n: 150, log_loss_gain: null })).toBe("open");
  });
});

describe("gateKey", () => {
  it("recognises every text the backend writes and leaves unknown ones alone", () => {
    const texts = [
      "needs 20 more games and 3 more days",
      "gate not passed: log-loss gain not significant",
      "gate not passed: margin NLL significantly worse",
      "gate not passed: worse than the champion against the market",
      "cooldown until 2027-01-10",
      "gate passed",
      "retirement criteria met",
      "something new",
    ];
    expect(texts.map(gateKey)).toEqual(["sample", "log_loss", "margin", "market", "cooldown", "passed", "retire", null]);
  });
});

describe("props", () => {
  const item = (over: Partial<PropItem>) => ({ player_name: "Nikola Jokić", team: "DEN", stat_type: "PTS", line: 27.5, over_odds: -110, prob_over: 0.54, book_implied_prob: 0.5, edge_pct: 1, expected_value_pct: 1, ...over }) as PropItem;
  const all = { stat: "ALL", sort: "EV_DESC", onlyValue: false, search: "" } as const;

  it("filters by statistic, value and name without accents", () => {
    const items = [item({}), item({ player_name: "Jalen Brunson", team: "NYK", stat_type: "REB", expected_value_pct: -2 })];
    expect(filterProps(items, { ...all, search: "jokic" })).toHaveLength(1);
    expect(filterProps(items, { ...all, search: "nyk" })[0].player_name).toBe("Jalen Brunson");
    expect(filterProps(items, { ...all, stat: "REBOUNDS" })).toHaveLength(1);
    expect(filterProps(items, { ...all, onlyValue: true })).toHaveLength(1);
  });
  it("sorts by the chosen measure without touching the original", () => {
    const items = [item({ line: 1, edge_pct: 9 }), item({ line: 5, edge_pct: 2, expected_value_pct: 8 })];
    expect(filterProps(items, all)[0].line).toBe(5);
    expect(filterProps(items, { ...all, sort: "EDGE_DESC" })[0].line).toBe(1);
    expect(filterProps(items, { ...all, sort: "LINE_DESC" })[0].line).toBe(5);
    expect(items[0].line).toBe(1);
  });
  it("shows the numbers of the side the row is about", () => {
    expect(propSide(item({ side: "under", under_odds: 120, prob_under: 0.47 }))).toMatchObject({ under: true, price: 2.2, model: 0.47 });
    expect(propSide(item({}))).toMatchObject({ under: false, model: 0.54 });
    expect(decimalFromAmerican(-110)).toBeCloseTo(1.909, 3);
  });
  it("maps stored codes to filters", () => {
    expect(["PTS", "reb", "PRA", "BLK"].map(statOf)).toEqual(["POINTS", "REBOUNDS", "PRA", undefined]);
  });
});

describe("heaviestAbsences", () => {
  const team = (abbreviation: string, entries: object[]) => ({ abbreviation, injuries: { entries } });
  it("ranks by impact times the chance of missing the game, and skips those without an impact", () => {
    const detail = {
      home_team: team("GSW", [
        { player_name: "Butler III, Jimmy", status: "Out", impact: 2.3, availability_prob: 0 },
        { player_name: "Star, Doubtful", status: "Doubtful", impact: 2, availability_prob: 0.25 },
        { player_name: "Bench, Deep", status: "Out", impact: 0, availability_prob: 0 },
      ]),
      away_team: team("DEN", [{ player_name: "Murray, Jamal", status: "Out", impact: 1.1, availability_prob: 0 }]),
    } as unknown as WeekGameItem;
    const result = heaviestAbsences([{ detail }, { detail: undefined }] as GameView[], 5);
    expect(result.map((entry) => [entry.player, entry.team, entry.points])).toEqual([["Jimmy Butler III", "GSW", 2.3], ["Doubtful Star", "GSW", 1.5], ["Jamal Murray", "DEN", 1.1]]);
  });
  it("reads names in either order", () => {
    expect(playerName("Butler III, Jimmy")).toBe("Jimmy Butler III");
    expect(playerName("Jimmy Butler")).toBe("Jimmy Butler");
  });
});
