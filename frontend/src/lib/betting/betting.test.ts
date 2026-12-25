import { describe, expect, it } from "vitest";

import type { PaperBetItem } from "@/lib/api";
import { balanceOf, byStrategyOrder, gameDays, groupSelections, ledgerDays, nickname, pickName, recordOf, seasonSteps, settledCount } from "./bets";
import { bookName, dayKey, decimal, line, percent, relative, shortDate, signed, signedPercent, weekdayDate } from "./format";
import { systemIssues } from "./status";
import type { DashboardSummaryResponse } from "@/lib/api";

const words = { wins: (t: string) => `${t} wins`, over: (p: string) => `Over ${p}`, under: (p: string) => `Under ${p}` };

function bet(over: Partial<PaperBetItem> & { gameId?: number; at?: string } = {}): PaperBetItem {
  const { gameId = 1, at = "2026-12-23T19:00:00", ...rest } = over;
  return {
    id: Math.random(), market: "h2h", side: "home", line: null, price_taken: 2, stake_units: 1, status: "pending",
    strategy: "flat", game: { id: gameId, home_team: "BOS", away_team: "OKC", commence_time: at }, ...rest,
  };
}

describe("format", () => {
  it("uses a real minus sign and never signs zero", () => {
    expect(signed(-24.865)).toBe("−24.9");
    expect(signed(3)).toBe("+3.0");
    expect(signed(-0.04)).toBe("0.0");
  });

  it("keeps a missing value missing", () => {
    for (const text of [signed(null), decimal(undefined), percent(null), signedPercent(Number.NaN)]) expect(text).toBe("–");
  });

  it("writes lines without padding and signs only spreads", () => {
    expect(line(5.5, true)).toBe("+5.5");
    expect(line(-3, true)).toBe("−3");
    expect(line(221.5, false)).toBe("221.5");
  });

  it("does not move a bare calendar date to the day before", () => {
    expect(dayKey("2026-12-23")).toBe("2026-12-23");
    expect(weekdayDate("2026-12-23", "en")).toBe("Wednesday, December 23");
    expect(shortDate("2026-12-23", "es")).toBe("mié 23 dic");
  });

  it("names the book, not the feed its price came from", () => {
    expect(["sgo_bovada", "Bovada (SportsGameOdds)", "bovada"].map(bookName)).toEqual(["Bovada", "Bovada", "Bovada"]);
    expect(bookName("newbook")).toBe("newbook");
    expect(bookName(null)).toBe("–");
  });

  it("describes distances in both directions", () => {
    const now = Date.parse("2026-12-25T12:00:00Z");
    expect(relative("2026-12-25T11:55:00Z", "es", now)).toBe("hace 5 min");
    expect(relative("2026-12-25T14:00:00Z", "en", now)).toBe("in 2 h");
    expect(relative("2026-12-21T12:00:00Z", "es", now)).toBe("hace 4 días");
  });
});

describe("bets", () => {
  it("shows one pick once, whatever strategies placed it, ordered by tip-off", () => {
    const groups = groupSelections([
      bet({ gameId: 2, at: "2026-12-25T21:00:00" }),
      bet({ strategy: "flat" }),
      bet({ strategy: "kelly_shrunk" }),
      bet({ market: "spreads", side: "away", line: 5.5 }),
    ]);
    expect(groups.map((g) => [g.gameId, g.market, g.strategies.length])).toEqual([[1, "h2h", 2], [1, "spreads", 1], [2, "h2h", 1]]);
  });

  it("keeps two different lines apart", () => {
    expect(groupSelections([bet({ market: "spreads", line: 5.5 }), bet({ market: "spreads", line: 6 })])).toHaveLength(2);
  });

  it("names what has to happen", () => {
    expect(pickName({ market: "h2h", side: "home" }, "BOS", "OKC", words)).toBe("BOS wins");
    expect(pickName({ market: "spreads", side: "away", line: 5.5 }, "BOS", "OKC", words)).toBe("OKC +5.5");
    expect(pickName({ market: "totals", side: "under", line: 221.5 }, "BOS", "OKC", words)).toBe("Under 221.5");
  });

  it("groups settled bets by game date and carries the balance", () => {
    const days = gameDays([
      bet({ status: "won", profit_units: 1.2, at: "2026-12-23T21:00:00" }),
      bet({ status: "lost", profit_units: -1, at: "2026-12-23T19:00:00" }),
      bet({ status: "push", profit_units: 0, at: "2026-12-22T19:00:00" }),
      bet({ status: "lost", profit_units: -1, at: "2026-12-22T19:00:00" }),
      bet({ status: "void", profit_units: 0 }),
      bet(),
    ]);
    expect(days.map((d) => [d.day, d.won, d.lost, d.push])).toEqual([["2026-12-22", 0, 1, 1], ["2026-12-23", 1, 1, 0]]);
    const steps = seasonSteps(days);
    expect(steps[1].from).toBe(-1);
    expect(steps[1].to).toBeCloseTo(-0.8);
    expect(balanceOf(days)).toBeCloseTo(-0.8);
    expect(settledCount(days)).toBe(4);
  });

  it("keeps one order of strategies and puts unknown ones last", () => {
    expect(["new_one", "line_move", "calibrated", "flat"].sort(byStrategyOrder)).toEqual(["flat", "calibrated", "line_move", "new_one"]);
  });

  it("reports the record per unit staked, leaving open and void bets out", () => {
    const record = recordOf([
      bet({ status: "won", profit_units: 1, stake_units: 1 }),
      bet({ status: "lost", profit_units: -0.5, stake_units: 0.5 }),
      bet({ status: "push", profit_units: 0, stake_units: 0.5 }),
      bet({ status: "void", profit_units: 0, stake_units: 5 }),
      bet(),
    ]);
    expect(record).toEqual({ settled: 3, won: 1, lost: 1, push: 1, pending: 1, net: 0.5, perUnit: 0.25 });
    expect(recordOf([]).perUnit).toBeNull();
  });

  it("lists the ledger from the newest game day, undecided bets included", () => {
    const days = ledgerDays([
      bet({ at: "2026-12-22T19:00:00", status: "lost", profit_units: -1 }),
      bet({ at: "2026-12-25T21:00:00", gameId: 3 }),
      bet({ at: "2026-12-25T19:00:00", gameId: 2 }),
    ]);
    expect(days.map((d) => [d.day, d.bets.map((b) => b.game.id)])).toEqual([["2026-12-25", [2, 3]], ["2026-12-22", [1]]]);
  });

  it("falls back to the abbreviation for an unknown team", () => {
    expect(nickname("POR")).toBe("Trail Blazers");
    expect(nickname("XYZ")).toBe("XYZ");
  });
});

describe("system issues", () => {
  const now = Date.parse("2026-12-25T07:20:00Z");
  function summary(patch: (s: DashboardSummaryResponse) => void = () => {}): DashboardSummaryResponse {
    const timer = { name: "nba-tick", status: "ok", reason: null, last_run: "2026-12-25T07:15:00Z", next_run: "2026-12-25T07:30:00Z", last_result: "success", timer_active_state: "active", service_active_state: "inactive" };
    const ok = (data: unknown) => ({ status: "ok", reason: null, data });
    const value = {
      generated_at: "2026-12-25T07:20:00Z",
      games: ok({ games: [] }), betting: ok({}), predictions: ok({}), models: ok({}), injuries: ok({}), roster_moves: ok({}), news: ok({}),
      telegram: ok({ configured: true, reachable: true, last_ok: null }),
      schedules: ok({ timers: [timer], last_capture: null }),
    } as unknown as DashboardSummaryResponse;
    patch(value);
    return value;
  }

  it("is quiet when everything ran", () => expect(systemIssues(summary(), now)).toEqual([]));

  it("reports a failed job, a job that stopped running and a section that failed", () => {
    const issues = systemIssues(summary((s) => {
      s.news.status = "error";
      const [tick] = s.schedules.data.timers;
      s.schedules.data.timers = [
        { ...tick, last_result: "exit-code" },
        { ...tick, name: "nba-news", next_run: "2026-12-25T04:00:00Z" },
        { ...tick, name: "nba-backup", timer_active_state: "inactive" },
      ];
    }), now);
    expect(issues).toEqual([
      { kind: "job_failed", name: "nba-tick" },
      { kind: "job_late", name: "nba-news" },
      { kind: "job_stopped", name: "nba-backup" },
      { kind: "section", name: "news" },
    ]);
  });

  it("reports Telegram only when it is configured and unreachable", () => {
    expect(systemIssues(summary((s) => { s.telegram.data.reachable = false; }), now)).toEqual([{ kind: "telegram", name: "telegram" }]);
    expect(systemIssues(summary((s) => { s.telegram.data.reachable = false; s.telegram.data.configured = false; }), now)).toEqual([]);
  });
});
