import { afterEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api";

function respond(status: number, body: unknown) {
  const mock = vi.fn().mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status, statusText: "Status text" }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("never caches a read and returns the parsed body", async () => {
    const fetchMock = respond(200, { series: {} });
    await expect(api.getPaperBankroll()).resolves.toEqual({ series: {} });
    expect(fetchMock).toHaveBeenCalledWith(`${api.API_BASE}/paper/bankroll`, { cache: "no-store" });
  });

  it("surfaces the backend detail as the error message", async () => {
    respond(429, { detail: "Credit guard refused props fetch" });
    await expect(api.runPropsAnalysis()).rejects.toThrow("Credit guard refused props fetch");
  });

  it("falls back to the HTTP status when the error body is not JSON", async () => {
    respond(502, "<html>");
    await expect(api.getLeague()).rejects.toThrow("Error 502: Status text");
  });

  it("omits the 'all' filters and keeps a zero offset", async () => {
    const fetchMock = respond(200, {});
    await api.getPaperBets({ strategy: "all", status: "open", limit: 20, offset: 0 });
    expect(fetchMock.mock.calls[0][0]).toBe(`${api.API_BASE}/paper/bets?status=open&limit=20&offset=0`);
  });

  it("keeps every client function reachable from @/lib/api", () => {
    for (const name of [
      "getHealth", "checkHealth", "shutdownServices", "getDashboardSummary", "getPlayers", "getVersusMatchup",
      "evaluateLineup", "getTrainingAnalysis", "fetchPlayerMatchups", "getTimeline", "getParallelShotZones",
      "getTodayProps", "getLeague", "getPaperSummary", "getWeek",
    ]) {
      expect(api, name).toHaveProperty(name);
    }
  });
});
