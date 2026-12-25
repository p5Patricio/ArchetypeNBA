"use client";

import Link from "next/link";
import type { DashboardSummaryResponse } from "@/lib/api";
import { balanceOf, gameDays, LIVE_TEST_STRATEGY, pickName, REFERENCE_STRATEGY, seasonSteps, settledCount } from "@/lib/betting/bets";
import { bankroll, dashboardSummary, pendingBets, recentBets, referenceBets, week } from "@/lib/betting/data";
import { clock, dayKey, longDate, relative, signed, weekdayDate } from "@/lib/betting/format";
import { buildGames, heaviestAbsences, type GameView } from "@/lib/betting/games";
import { useNow, useResource } from "@/lib/betting/useResource";
import { ErrorBars, SeasonSteps } from "./charts";
import { GameLine } from "./picks";
import { Async, Failure, Loading, Plane, TextLink, toneOf } from "./ui";
import { useCopy } from "./useCopy";

const HOUR = 3_600_000;

/**
 * The dashboard, in the order the questions come up: what is in play today, how the last game day
 * went, how the season is going and whether any of it beats the market.
 */
export function Home() {
  return (
    // On a phone the columns dissolve and the season comes first: one glance answers "how am I doing".
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <div className="flex flex-col max-lg:contents">
        <Today />
        <LastDay />
      </div>
      <div className="flex flex-col max-lg:contents">
        <Season />
        <Evidence />
      </div>
      <Headlines />
      <Absences />
    </div>
  );
}

function useTodayGames() {
  const weekState = useResource(week);
  const recent = useResource(recentBets);
  const summary = useResource(dashboardSummary);
  const now = useNow();
  const scores = summary.data?.games.status === "ok" ? summary.data.games.data.games : [];
  const games = buildGames(weekState.data ?? [], scores, recent.data ?? []);
  const today = now ? dayKey(new Date(now)) : "";
  return { weekState, recent, now, today, games, todays: games.filter((game) => game.day === today) };
}

function Today() {
  const { c, lang } = useCopy();
  const { weekState, recent, now, today, games, todays } = useTodayGames();
  const pending = useResource(pendingBets);
  const next = games.filter((game) => game.day > today);
  const nextDay = next[0]?.day;
  // The bets answer first; the list waits for the games only while neither knows about today.
  const ready = now > 0 && (weekState.data !== undefined || todays.length > 0);
  const overdue = (pending.data ?? []).filter((bet) => now - Date.parse(bet.game.commence_time) > 12 * HOUR).length;

  if (!ready) {
    return (
      <Plane level={1} title={c.home.title} className="flex-1">
        {weekState.error && !weekState.loading ? <Failure message={weekState.error} onRetry={weekState.retry} /> : <Loading rows={5} height="4.5rem" />}
      </Plane>
    );
  }

  const shown = todays.length ? todays : next.filter((game) => game.day === nextDay);
  return (
    <Plane level={1} title={c.home.today(todays.length)} note={`${c.home.hello} ${todayLine(todays, now, nextDay, recent.data !== undefined)}`} className="flex-1">
      {overdue ? <p className="mt-3 font-semibold">{c.home.overdue(overdue)}</p> : null}
      {weekState.error && !weekState.loading && !weekState.data ? <Failure message={weekState.error} onRetry={weekState.retry} /> : null}
      <ul className="mt-5 divide-y divide-rule border-t border-rule">
        {shown.map((game) => (
          <li key={game.id}>
            <Link href={`/week?game=${game.id}`} className="block hover:bg-plane-2">
              <GameLine game={game} />
            </Link>
          </li>
        ))}
      </ul>
    </Plane>
  );

  function todayLine(list: GameView[], at: number, following: string | undefined, betsKnown: boolean): string {
    if (list.length === 0) return following ? c.home.next(weekdayDate(following, lang)) : c.home.noNext;
    if (!betsKnown) return "";
    const picks = list.flatMap((game) => game.selections).filter((pick) => pick.strategies.includes(REFERENCE_STRATEGY));
    const open = picks.filter((pick) => pick.bets[0].status === "pending");
    if (open.length) {
      const first = open[0].commenceTime;
      return c.home.inPlay(open.length, Date.parse(first) > at ? clock(first) : null);
    }
    if (picks.length) return c.home.allDecided;
    return list.some((game) => Date.parse(game.commenceTime) > at) ? c.home.noneYet : c.home.noneToday;
  }
}

function LastDay() {
  const { c, lang } = useCopy();
  const bets = useResource(referenceBets);
  const day = bets.data ? gameDays(bets.data).at(-1) : undefined;
  return (
    <Plane
      tone="plane2"
      title={day ? c.home.lastDay(weekdayDate(day.day, lang)) : c.home.lastDay("").replace(/, $/, "")}
      action={<TextLink href="/paper">{c.home.seeBets}</TextLink>}
    >
      <Async of={bets} fallback={<Loading rows={2} />}>
        {() =>
          day ? (
            <>
              <p className="bt-title mt-2">{c.home.lastDayResult(day.won, day.won + day.lost + day.push, signed(day.net))}</p>
              <ul className="mt-4 grid gap-x-8 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
                {day.bets.map((bet) => (
                  <li key={bet.id} className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={`size-3 shrink-0 ${bet.status === "won" ? "bg-win" : bet.status === "lost" ? "bg-loss" : "bg-mut"}`} />
                    <span className="min-w-0 truncate">{pickName(bet, bet.game.home_team, bet.game.away_team, c.common.pick)}</span>
                    <span className="sr-only">{c.common.result[bet.status]}</span>
                    <span className="bt-num ml-auto font-semibold">{signed(bet.profit_units)}</span>
                  </li>
                ))}
              </ul>
              <p className="bt-small mt-4 text-mut">{c.home.lastDayNote}</p>
            </>
          ) : (
            <p className="mt-3 text-mut">{c.home.noLastDay}</p>
          )
        }
      </Async>
    </Plane>
  );
}

function Season() {
  const { c } = useCopy();
  const bets = useResource(referenceBets);
  return (
    <Plane tone="deep" title={c.home.season} action={<TextLink href="/paper">{c.home.seeBets}</TextLink>} className="max-lg:-order-1">
      <Async of={bets} fallback={<Loading rows={3} height="5.5rem" />}>
        {(list) => {
          const days = gameDays(list);
          return days.length ? (
            <>
              <p className="mt-3">
                <span className="bt-figure block">{signed(balanceOf(days))}</span>
                <span className="mt-2 block text-lg text-mut">{c.home.seasonNote(settledCount(days))}</span>
              </p>
              <SeasonSteps steps={seasonSteps(days)} />
            </>
          ) : (
            <p className="mt-3 text-mut">{c.home.noLastDay}</p>
          );
        }}
      </Async>
    </Plane>
  );
}

function Evidence() {
  const { c } = useCopy();
  const summary = useResource(dashboardSummary);
  return (
    <Plane tone="deep" className="flex-1 lg:pt-0">
      <div>
        <Async
          of={summary}
          fallback={
            <>
              <h2 className="bt-head">{c.common.model}, {c.common.market.toLowerCase()}</h2>
              <Loading rows={2} height="1.25rem" slow />
            </>
          }
        >
          {(data) => <Skill summary={data} />}
        </Async>
      </div>
      <Strategies />
    </Plane>
  );
}

function Skill({ summary }: { summary: DashboardSummaryResponse }) {
  const { c } = useCopy();
  const skill = summary.betting.status === "ok" ? summary.betting.data.champion_skill : null;
  if (!skill || skill.brier_model == null || skill.brier_market == null) return <p className="text-mut">{c.home.noSkill}</p>;
  const ahead = skill.brier_model < skill.brier_market;
  return (
    <>
      <h2 className="bt-head">{ahead ? c.home.ahead : c.home.behind}</h2>
      <ErrorBars rows={[{ label: c.common.model, value: skill.brier_model, strong: true }, { label: c.common.market, value: skill.brier_market }]} />
      <p className="bt-small mt-3 text-mut">
        {c.home.errorNote(skill.games_compared)} {ahead ? c.home.aheadNote : ""}
      </p>
    </>
  );
}

function Strategies() {
  const { c } = useCopy();
  const state = useResource(bankroll);
  return (
    <div className="mt-8">
      <h2 className="bt-head">{c.home.byStrategy}</h2>
      <Async of={state} fallback={<Loading rows={5} height="2.25rem" />}>
        {({ series }) => (
          <ul className="bt-num mt-3 divide-y divide-rule border-t border-rule">
            {Object.entries(series)
              .map(([strategy, points]) => ({ strategy, settled: points.length, net: points.at(-1)?.cumulative_profit_units ?? null }))
              .sort((a, b) => Number(b.strategy === REFERENCE_STRATEGY) - Number(a.strategy === REFERENCE_STRATEGY) || b.settled - a.settled)
              .map(({ strategy, settled, net }) => (
                <li key={strategy}>
                  <Link href={`/paper?strategy=${strategy}`} className="flex min-h-11 items-center gap-3 hover:bg-plane-2">
                    <span className="min-w-0">
                      {c.common.strategies[strategy] ?? strategy}
                      <span className="bt-small text-mut">
                        {" "}
                        {settled ? settled : c.home.noBets}
                        {strategy === LIVE_TEST_STRATEGY ? `, ${c.home.trial}` : ""}
                      </span>
                    </span>
                    <span className={`ml-auto font-semibold ${toneOf(net)}`}>{signed(net)}</span>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </Async>
    </div>
  );
}

function Headlines() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  const now = useNow();
  return (
    <Plane title={c.home.headlines} action={<TextLink href="/news">{c.home.moreNews}</TextLink>}>
      <Async of={summary} fallback={<Loading rows={5} slow />}>
        {({ news }) => {
          const items = news.status === "ok" ? news.data.items.filter((item) => item.title && item.url).slice(0, 5) : [];
          return items.length ? (
            <ul className="mt-3 divide-y divide-rule border-t border-rule">
              {items.map((item) => (
                <li key={item.url}>
                  <a href={item.url!} target="_blank" rel="noreferrer" className="block py-3 hover:bg-plane-2">
                    <span className="font-semibold">{item.title}</span>
                    <span className="bt-small block text-mut">
                      {[item.source, relative(item.published_at, lang, now)].filter(Boolean).join(", ")}
                      <span className="sr-only"> ({c.news.newTab})</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-mut">{c.home.noHeadlines}</p>
          );
        }}
      </Async>
    </Plane>
  );
}

function Absences() {
  const { c, lang } = useCopy();
  const { weekState, todays } = useTodayGames();
  const reportAt = todays.find((game) => game.detail?.injury_snapshot_timestamp)?.detail?.injury_snapshot_timestamp;
  return (
    <Plane tone="plane2" title={c.home.absences}>
      <Async of={weekState} fallback={<Loading rows={5} />}>
        {() => {
          const absences = heaviestAbsences(todays, 6);
          return absences.length ? (
            <>
              <ul className="bt-num mt-3 divide-y divide-rule border-t border-rule">
                {absences.map((absence) => (
                  <li key={absence.player} className="flex items-baseline gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="font-semibold">{absence.player}</span>{" "}
                      <span className="text-mut">
                        {absence.team}, {c.injury[absence.status] ?? absence.status}
                      </span>
                    </span>
                    <span className="ml-auto shrink-0">{c.home.absencesFor(absence.points)}</span>
                  </li>
                ))}
              </ul>
              {reportAt ? <p className="bt-small mt-3 text-mut">{c.home.absencesNote(`${longDate(reportAt, lang)}, ${clock(reportAt)}`)}</p> : null}
            </>
          ) : (
            <p className="mt-3 text-mut">{c.home.noAbsences}</p>
          );
        }}
      </Async>
    </Plane>
  );
}
