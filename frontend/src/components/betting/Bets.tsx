"use client";

import { useState } from "react";
import type { PaperBetItem, PaperSummaryResponse } from "@/lib/api";
import { byStrategyOrder, gameDays, ledgerDays, LIVE_TEST_STRATEGY, pickName, recordOf, REFERENCE_STRATEGY, seasonSteps } from "@/lib/betting/bets";
import { bankroll, paperSummary, strategyBets } from "@/lib/betting/data";
import { bookName, decimal, integer, percent, signed, signedPercent, weekdayDate } from "@/lib/betting/format";
import { useQueryState } from "@/lib/betting/useQueryState";
import { useResource } from "@/lib/betting/useResource";
import { ErrorBars, IntervalBar, intervalScale, SeasonSteps, type Interval } from "./charts";
import { Async, Loading, Plane, toneOf } from "./ui";
import { useCopy } from "./useCopy";

const DAYS_PER_PAGE = 10;
const STATUSES = ["all", "pending", "won", "lost"] as const;

export function Bets() {
  const { get, set } = useQueryState();
  const strategies = useResource(bankroll);
  const known = Object.keys(strategies.data?.series ?? {}).sort(byStrategyOrder);
  const asked = get("strategy");
  const strategy = asked && (known.length === 0 || known.includes(asked)) ? asked : REFERENCE_STRATEGY;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <Strategies strategies={strategies} known={known} selected={strategy} onSelect={(next) => set({ strategy: next === REFERENCE_STRATEGY ? null : next })} />
      <Season strategy={strategy} />
      {/* A different strategy starts its history from the top again. */}
      <Ledger key={strategy} strategy={strategy} />
      <Evidence />
    </div>
  );
}

function Strategies({ strategies, known, selected, onSelect }: { strategies: ReturnType<typeof useResource>; known: string[]; selected: string; onSelect: (strategy: string) => void }) {
  const { c } = useCopy();
  return (
    <Plane level={1} title={c.bets.title} note={c.bets.lead}>
      <Async of={strategies} fallback={<Loading rows={6} height="4rem" />}>
        {() => (
          <div role="radiogroup" aria-label={c.bets.strategy} className="mt-5 divide-y divide-rule border-t border-rule">
            {known.map((strategy) => (
              <StrategyRow key={strategy} strategy={strategy} selected={strategy === selected} onSelect={() => onSelect(strategy)} />
            ))}
          </div>
        )}
      </Async>
    </Plane>
  );
}

/** The chosen strategy takes the colour of the season plane it touches. */
function StrategyRow({ strategy, selected, onSelect }: { strategy: string; selected: boolean; onSelect: () => void }) {
  const { c, lang } = useCopy();
  const bets = useResource(strategyBets(strategy));
  const record = bets.data ? recordOf(bets.data) : null;
  const decided = record ? record.won + record.lost : 0;
  return (
    <label
      data-tone={selected ? "deep" : undefined}
      className={`-mx-5 grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-5 py-3 text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-[var(--focus-ring)] lg:-mx-8 lg:px-8 xl:grid-cols-[minmax(0,1fr)_7rem_7rem_6rem] ${selected ? "bg-plane" : "hover:bg-plane-2"}`}
    >
      <span className="min-w-0">
        <input type="radio" name="strategy" className="sr-only" checked={selected} onChange={onSelect} />
        <span className="text-lg font-semibold">{c.common.strategies[strategy] ?? strategy}</span>
        {strategy === LIVE_TEST_STRATEGY ? <span className="text-mut">, {c.home.trial}</span> : null}
        <span className="bt-small block text-mut">{c.common.strategyDetail[strategy]}</span>
      </span>
      <Stat className="max-xl:hidden" value={record ? integer(record.settled, lang) : ""} label={c.home.settled(0).replace("0 ", "")} />
      <Stat className="max-xl:hidden" value={record ? percent(decided ? record.won / decided : null) : ""} label={c.bets.hits.toLowerCase()} />
      <span className={`bt-num text-right text-xl font-bold ${toneOf(record?.settled ? record.net : null)}`}>
        {record ? (record.settled ? signed(record.net) : <span className="text-base font-normal text-mut">{c.home.noBets}</span>) : ""}
      </span>
    </label>
  );
}

function Stat({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  return (
    <span className={`bt-num text-right ${className}`}>
      <span className="font-semibold">{value}</span>
      <span className="bt-small block text-mut">{label}</span>
    </span>
  );
}

function Season({ strategy }: { strategy: string }) {
  const { c } = useCopy();
  const bets = useResource(strategyBets(strategy));
  return (
    <Plane tone="deep" title={c.bets.seasonOf((c.common.strategies[strategy] ?? strategy).toLowerCase())}>
      <Async of={bets} fallback={<Loading rows={3} height="5.5rem" />}>
        {(list) => {
          const days = gameDays(list);
          const record = recordOf(list);
          return days.length ? (
            <>
              <p className="mt-3">
                <span className="bt-figure block">{signed(record.net)}</span>
                <span className="mt-2 block text-lg text-mut">{c.home.seasonNote(record.settled)}</span>
              </p>
              <SeasonSteps steps={seasonSteps(days)} />
              <dl className="bt-num mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 [&_dt]:whitespace-nowrap">
                <dt className="text-mut">{c.bets.hits}</dt>
                <dd className="text-right">{c.bets.record(record.won, record.lost, record.push)}</dd>
                <dt className="text-mut">{c.bets.perUnit}</dt>
                <dd className="text-right">{signedPercent(record.perUnit)}</dd>
                <dt className="text-mut">{c.bets.statuses.pending}</dt>
                <dd className="text-right">{record.pending}</dd>
              </dl>
            </>
          ) : (
            <p className="mt-3 text-mut">{list.length ? c.home.noLastDay : c.bets.noneInStrategy}</p>
          );
        }}
      </Async>
    </Plane>
  );
}

function Ledger({ strategy }: { strategy: string }) {
  const { c, lang } = useCopy();
  const bets = useResource(strategyBets(strategy));
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const [pages, setPages] = useState(1);
  return (
    <Plane title={`${c.bets.ledger}, ${(c.common.strategies[strategy] ?? strategy).toLowerCase()}`}>
      <Async of={bets} fallback={<Loading rows={8} />}>
        {(list) => {
          if (list.length === 0) return <p className="mt-3 text-mut">{c.bets.noneInStrategy}</p>;
          const days = ledgerDays(list.filter((bet) => status === "all" || bet.status === status));
          return (
            <>
              <div role="group" aria-label={c.bets.status} className="mt-4 flex flex-wrap">
                {STATUSES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="bt-button"
                    aria-pressed={status === value}
                    onClick={() => {
                      setStatus(value);
                      setPages(1);
                    }}
                  >
                    {c.bets.statuses[value]}
                  </button>
                ))}
              </div>
              {days.length === 0 ? <p className="mt-5 text-mut">{c.bets.noneInLedger}</p> : null}
              {days.slice(0, pages * DAYS_PER_PAGE).map(({ day, bets: dayBets }) => {
                const record = recordOf(dayBets);
                return (
                  <section key={day} className="mt-6">
                    <h3 className="bt-num flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule pb-2 text-lg font-semibold">
                      <span className="first-letter:uppercase">{weekdayDate(day, lang)}</span>
                      {record.settled && status === "all" ? (
                        <span>
                          <span className="font-normal text-mut">{c.common.of(record.won, record.settled)}, </span>
                          <span className={toneOf(record.net)}>{signed(record.net)}</span>
                        </span>
                      ) : null}
                    </h3>
                    <ul>
                      {dayBets.map((bet) => (
                        <LedgerRow key={bet.id} bet={bet} />
                      ))}
                    </ul>
                  </section>
                );
              })}
              {days.length > pages * DAYS_PER_PAGE ? (
                <button type="button" className="bt-button mt-6 w-full" onClick={() => setPages(pages + 1)}>
                  {c.bets.showMore}
                </button>
              ) : null}
            </>
          );
        }}
      </Async>
    </Plane>
  );
}

function LedgerRow({ bet }: { bet: PaperBetItem }) {
  const { c } = useCopy();
  const { home_team: home, away_team: away } = bet.game;
  const status = c.common.result[bet.status] ?? bet.status;
  return (
    <li className="bt-num grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2 xl:grid-cols-[8.5rem_7.5rem_minmax(0,1fr)_7rem_5rem]">
      <span className="font-semibold">{pickName(bet, home, away, c.common.pick)}</span>
      <span className="text-mut max-xl:hidden">
        {away} {c.common.at} {home}
      </span>
      <span className="text-mut max-xl:order-1 max-xl:text-[0.9375rem]">
        <span className="xl:hidden">
          {away} {c.common.at} {home},{" "}
        </span>
        {c.bets.stake(decimal(bet.stake_units))} {c.games.placedWith(decimal(bet.price_taken), bookName(bet.book))}
      </span>
      <span className="bt-small whitespace-nowrap text-right text-mut max-xl:order-1">{bet.clv_pct == null ? "" : c.bets.closingValue(signedPercent(bet.clv_pct))}</span>
      <span className="text-right">
        {bet.profit_units != null && bet.status !== "pending" ? (
          <span className={`font-semibold ${toneOf(bet.profit_units)}`}>
            <span className="sr-only">{status}, </span>
            {signed(bet.profit_units, 2)}
          </span>
        ) : (
          <span className="bg-play px-2 py-0.5 font-semibold text-play-ink">{c.bets.inPlay}</span>
        )}
      </span>
    </li>
  );
}

function Evidence() {
  const { c } = useCopy();
  const summary = useResource(paperSummary);
  return (
    <Plane tone="plane2" title={c.bets.evidence}>
      <Async of={summary} fallback={<Loading rows={6} height="3.5rem" slow />}>
        {(data) => (
          <div className="mt-1 grid gap-9">
            <ClosingPrice data={data} />
            <Probabilities data={data} />
            <LiveTest data={data} />
            <ByMarket data={data} />
          </div>
        )}
      </Async>
    </Plane>
  );
}

function ClosingPrice({ data }: { data: PaperSummaryResponse }) {
  const { c } = useCopy();
  const { pinnacle_clv: clv } = data;
  const { total, ...reasons } = clv.exclusions;
  const interval: Interval | null =
    clv.mean_clv != null && clv.std_err != null ? { mean: clv.mean_clv, low: clv.mean_clv - 1.96 * clv.std_err, high: clv.mean_clv + 1.96 * clv.std_err } : null;
  const verdict = !interval ? c.bets.clvNone : interval.low > 0 ? c.bets.evidenceAbove : interval.high < 0 ? c.bets.evidenceBelow : c.bets.evidenceNo;
  return (
    <section>
      <p className="text-lg">{verdict}</p>
      {interval ? (
        <>
          <h3 className="mt-5 font-semibold">{c.bets.clvTitle}</h3>
          <Range interval={interval} text={signedPercent} />
          <p className="bt-small mt-2 text-mut">{c.bets.clvNote(clv.games)}</p>
        </>
      ) : null}
      {clv.late_bets ? (
        <>
          <h3 className="mt-6 font-semibold">{c.bets.lateTitle}</h3>
          <p className="mt-1 text-mut">{c.bets.lateNote(clv.late_bets, clv.late_games ?? 0, signedPercent(clv.late_edge_at_entry))}</p>
        </>
      ) : null}
      {clv.same_book_avg_clv != null ? <p className="mt-4 text-mut">{c.bets.sameBook(signedPercent(clv.same_book_avg_clv), clv.same_book_clv_bets)}</p> : null}
      {total ? (
        <details className="mt-3">
          <summary className="bt-link flex min-h-11 cursor-pointer items-center font-semibold">
            {c.bets.excluded}: {total}
          </summary>
          <dl className="bt-num grid grid-cols-[1fr_auto] gap-y-1.5">
            {Object.entries(reasons)
              .filter(([, count]) => count > 0)
              .map(([reason, count]) => (
                <div key={reason} className="contents">
                  <dt className="text-mut">{c.bets.exclusions[reason] ?? reason}</dt>
                  <dd className="text-right">{count}</dd>
                </div>
              ))}
          </dl>
        </details>
      ) : null}
    </section>
  );
}

/** One interval with its three numbers written: colour and position are never the only carriers. */
function Range({ interval, text }: { interval: Interval; text: (value: number) => string }) {
  const { c } = useCopy();
  const margin = c.models.interval(text(interval.low), text(interval.high));
  return (
    <>
      <p className="bt-num mt-1">
        <span className="text-xl font-bold">{text(interval.mean)}</span> <span className="text-mut">{margin}</span>
      </p>
      <IntervalBar interval={interval} scale={intervalScale([interval])} label={`${text(interval.mean)}, ${margin}`} />
    </>
  );
}

function Probabilities({ data }: { data: PaperSummaryResponse }) {
  const { c } = useCopy();
  const { brier } = data;
  return (
    <section>
      <h3 className="font-semibold">{c.bets.brierTitle}</h3>
      {brier.brier_model != null && brier.brier_market != null ? (
        <>
          <ErrorBars rows={[{ label: c.common.model, value: brier.brier_model, strong: true }, { label: c.common.market, value: brier.brier_market }]} />
          <p className="bt-small mt-2 text-mut">{c.home.errorNote(brier.games_compared)}</p>
        </>
      ) : (
        <p className="mt-1 text-mut">{c.home.noSkill}</p>
      )}
    </section>
  );
}

function LiveTest({ data }: { data: PaperSummaryResponse }) {
  const { c } = useCopy();
  const test = data.line_move_live_test;
  if (!test || !test.settled) return null;
  const roi = test.roi && { mean: test.roi.mean, low: test.roi.ci_low, high: test.roi.ci_high };
  const points = test.points_clv && { mean: test.points_clv.mean, low: test.points_clv.ci_low, high: test.points_clv.ci_high };
  return (
    <section>
      <h3 className="font-semibold">{c.bets.trialTitle}</h3>
      <p className="bt-small mt-1 text-mut">{c.bets.trialNote(test.settled)}</p>
      {roi ? (
        <div className="mt-3">
          <h4 className="text-mut">{c.bets.trialRoi}</h4>
          <Range interval={roi} text={signedPercent} />
        </div>
      ) : null}
      {points ? (
        <div className="mt-3">
          <h4 className="text-mut">{c.bets.trialPoints}</h4>
          <Range interval={points} text={(value) => signed(value, 2)} />
          {points.low <= 0 ? <p className="mt-1">{c.bets.trialVerdict}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function ByMarket({ data }: { data: PaperSummaryResponse }) {
  const { c, lang } = useCopy();
  if (!data.markets?.length) return null;
  return (
    <section>
      <h3 className="font-semibold">{c.bets.byMarket}</h3>
      <table className="bt-num mt-2 w-full">
        <thead className="bt-small text-mut">
          <tr className="*:pb-1.5 *:font-normal">
            <th className="text-left">
              <span className="sr-only">{c.bets.byMarket}</span>
            </th>
            <th className="text-right">{c.bets.settled}</th>
            <th className="text-right">{c.bets.perUnit}</th>
          </tr>
        </thead>
        <tbody>
          {data.markets.map((market) => (
            <tr key={market.market} className="border-t border-rule *:py-2">
              <th scope="row" className="text-left font-normal">
                {c.common.markets[market.market] ?? market.market}
              </th>
              <td className="text-right">{integer(market.settled, lang)}</td>
              <td className="text-right font-semibold">{signedPercent(market.roi)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="bt-small mt-2 text-mut">{c.bets.byMarketNote}</p>
    </section>
  );
}
