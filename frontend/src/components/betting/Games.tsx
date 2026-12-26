"use client";

import type { SideMarketView, TeamWeekView } from "@/lib/api";
import { nickname, pickName } from "@/lib/betting/bets";
import { modelName } from "@/lib/betting/copy";
import { dashboardSummary, recentBets, week } from "@/lib/betting/data";
import { bookName, clock, dayKey, decimal, longDate, percent, relative, signed, weekdayDate } from "@/lib/betting/format";
import { buildGames, playerName, type GameView } from "@/lib/betting/games";
import { useMediaQuery } from "@/lib/betting/useMediaQuery";
import { useQueryState } from "@/lib/betting/useQueryState";
import { useNow, useResource } from "@/lib/betting/useResource";
import { GameLine } from "./picks";
import { Async, Loading, Plane } from "./ui";
import { useCopy } from "./useCopy";

/** With fewer games than this the whole list is on screen and filters would only be in the way. */
const FILTERS_FROM = 6;

export function Games() {
  const { c, lang } = useCopy();
  const { get, set } = useQueryState();
  const weekState = useResource(week);
  const recent = useResource(recentBets);
  const summary = useResource(dashboardSummary);
  const now = useNow();
  const wide = useMediaQuery("(min-width: 1024px)");

  const today = now ? dayKey(new Date(now)) : "";
  const scores = summary.data?.games.status === "ok" ? summary.data.games.data.games : [];
  const games = buildGames(weekState.data ?? [], scores, recent.data ?? []).filter((game) => game.day >= today);
  const team = get("team") ?? "";
  const onlyBets = get("bets") === "1";
  const shown = games.filter(
    (game) => (!team || game.home.abbreviation === team || game.away.abbreviation === team) && (!onlyBets || game.selections.length > 0),
  );
  const days = [...new Set(shown.map((game) => game.day))];
  const teams = [...new Set(games.flatMap((game) => [game.home.abbreviation, game.away.abbreviation]))].sort((a, b) => nickname(a).localeCompare(nickname(b)));

  const asked = shown.find((game) => String(game.id) === get("game"));
  // A wide screen always has room for a detail; a phone opens one only when asked.
  const selected = asked ?? (wide ? (shown.find((game) => !game.final) ?? shown[0]) : undefined);
  const choose = (game: GameView) => set({ game: !wide && selected?.id === game.id ? null : String(game.id) });

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <Plane level={1} title={c.games.title} note={c.games.lead} className="lg:min-h-[calc(100vh-8rem)] lg:pr-0">
        <Async of={weekState} fallback={<Loading rows={6} height="4.5rem" />}>
          {() =>
            games.length === 0 ? (
              <p className="mt-5 text-lg">{c.games.none}</p>
            ) : (
              <>
                {games.length >= FILTERS_FROM || team || onlyBets ? (
                  <div className="mt-5 flex flex-wrap gap-2 lg:pr-8">
                    <button type="button" className="bt-button" aria-pressed={onlyBets} onClick={() => set({ bets: onlyBets ? null : "1" })}>
                      {c.games.onlyBets}
                    </button>
                    <select className="bt-field" aria-label={c.games.team} value={team} onChange={(event) => set({ team: event.target.value || null })}>
                      <option value="">{c.games.allTeams}</option>
                      {teams.map((abbreviation) => (
                        <option key={abbreviation} value={abbreviation}>
                          {nickname(abbreviation)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {shown.length === 0 ? (
                  <p className="mt-6">
                    {c.games.noneFiltered}{" "}
                    <button type="button" className="bt-link cursor-pointer font-semibold" onClick={() => set({ bets: null, team: null })}>
                      {c.games.clear}
                    </button>
                  </p>
                ) : null}
                {days.map((day) => (
                  <section key={day} className="mt-7">
                    <h2 className="bt-head first-letter:uppercase">{weekdayDate(day, lang)}</h2>
                    <ul className="mt-3 divide-y divide-rule border-t border-rule">
                      {shown
                        .filter((game) => game.day === day)
                        .map((game) => {
                          const open = selected?.id === game.id;
                          return (
                            <li key={game.id}>
                              {/* The chosen row takes the colour of the detail plane it touches. */}
                              <button
                                type="button"
                                onClick={() => choose(game)}
                                aria-expanded={wide ? undefined : open}
                                aria-current={wide && open ? "true" : undefined}
                                className={`-ml-5 block w-[calc(100%+2.5rem)] cursor-pointer px-5 lg:-ml-8 lg:w-[calc(100%+2rem)] lg:px-8 ${open ? "bg-plane-2" : "hover:bg-plane-2"}`}
                              >
                                <GameLine game={game} />
                              </button>
                              {open && !wide ? (
                                <div className="-mx-5 bg-plane-2 px-5 pb-7">
                                  <GameDetail game={game} now={now} />
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                    </ul>
                  </section>
                ))}
              </>
            )
          }
        </Async>
      </Plane>
      {wide ? (
        <section data-tone="plane2" aria-live="polite" className="bg-plane-2">
          {/* It scrolls on its own and may hold no control, so the keyboard needs a way in. */}
          <div tabIndex={0} role="region" aria-label={c.games.detail} className="sticky top-15 max-h-[calc(100vh-3.75rem)] overflow-y-auto p-8 focus-visible:-outline-offset-4">
            {selected ? (
              <>
                <h2 className="bt-title">
                  {nickname(selected.away.abbreviation)} {c.common.at} {nickname(selected.home.abbreviation)}
                </h2>
                <p className="mt-1.5 text-mut">
                  {weekdayDate(selected.commenceTime, lang)}, {selected.final ? c.games.final.toLowerCase() : clock(selected.commenceTime)}
                </p>
                <GameDetail game={selected} now={now} />
              </>
            ) : weekState.data ? (
              <p className="text-mut">{c.games.choose}</p>
            ) : (
              <Loading rows={4} height="4rem" />
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function GameDetail({ game, now }: { game: GameView; now: number }) {
  const { c, lang } = useCopy();
  const { detail } = game;
  const margin = detail?.champion_prediction?.projected_margin;
  const modelAway = game.modelHome === null ? null : 1 - game.modelHome;
  const marketAway = game.marketHome === null ? null : 1 - game.marketHome;
  const sides = [
    { team: game.away.abbreviation, model: modelAway, market: marketAway, price: detail?.away_market },
    { team: game.home.abbreviation, model: game.modelHome, market: game.marketHome, price: detail?.home_market },
  ];
  const age = detail?.home_market.quote_age_minutes ?? detail?.away_market.quote_age_minutes;

  return (
    <div className="mt-6 grid gap-8">
      <section>
        <h3 className="bt-head">{c.games.probability}</h3>
        <table className="bt-num mt-2 w-full">
          <thead>
            <tr className="bt-small text-mut *:pb-1.5 *:font-normal">
              <th className="text-left">
                <span className="sr-only">{c.games.team}</span>
              </th>
              <th className="text-right">{c.common.model}</th>
              <th className="text-right">{c.common.market}</th>
              <th className="text-right">{c.games.difference}</th>
              <th className="text-right">{c.games.prices}</th>
            </tr>
          </thead>
          <tbody>
            {sides.map((side) => (
              <tr key={side.team} className="border-t border-rule *:py-2.5 *:align-top">
                <th scope="row" className="text-left font-semibold">
                  {side.team}
                </th>
                <td className="text-right font-semibold">{percent(side.model)}</td>
                <td className="text-right">{percent(side.market)}</td>
                <td className="text-right">{signed(side.model === null || side.market === null ? null : (side.model - side.market) * 100)}</td>
                <td className="text-right">
                  <Price side={side.price} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {margin != null ? (
          <p className="mt-3">
            {Math.abs(margin) < 0.5 ? c.games.even : c.games.margin(nickname(margin > 0 ? game.home.abbreviation : game.away.abbreviation), Math.abs(margin).toFixed(1))}
          </p>
        ) : null}
        <SideReasons sides={sides} />
        {age != null ? <p className="bt-small mt-2 text-mut">{c.games.priceAge(relative(new Date(now - age * 60_000).toISOString(), lang, now))}</p> : null}
      </section>

      <section>
        <h3 className="bt-head">{c.games.placed}</h3>
        {game.selections.length ? (
          <ul className="mt-2 divide-y divide-rule border-t border-rule">
            {game.selections.map((selection) => (
              <li key={selection.key} className="py-2.5">
                <p className="font-semibold">
                  {pickName(selection, selection.home, selection.away, c.common.pick)}
                  <span className="font-normal text-mut"> {(c.common.result[selection.bets[0].status] ?? "").toLowerCase()}</span>
                </p>
                <ul className="bt-small bt-num mt-0.5 text-mut">
                  {selection.bets.map((bet) => (
                    <li key={bet.id}>
                      {c.common.strategies[bet.strategy] ?? bet.strategy}: {c.bets.stake(decimal(bet.stake_units))} {c.games.placedWith(decimal(bet.price_taken), bookName(bet.book))}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-mut">{c.games.noPlaced}</p>
        )}
      </section>

      {detail ? (
        <section>
          <h3 className="bt-head">{c.games.injuries}</h3>
          <div className="mt-2 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <TeamInjuries team={detail.away_team} />
            <TeamInjuries team={detail.home_team} />
          </div>
          {detail.injury_snapshot_timestamp ? (
            <p className="bt-small mt-3 text-mut">
              {c.games.injuryReport(`${longDate(detail.injury_snapshot_timestamp, lang)}, ${clock(detail.injury_snapshot_timestamp)}`)}.{detail.injury_snapshot_stale ? ` ${c.games.staleInjuries}` : ""}
            </p>
          ) : null}
        </section>
      ) : null}

      {detail?.challenger_predictions.length ? (
        <section>
          <h3 className="bt-head">{c.games.others}</h3>
          <ul className="bt-num mt-2 divide-y divide-rule border-t border-rule">
            {detail.challenger_predictions.map((prediction) => {
              const home = prediction.p_home >= 0.5;
              const { name, version } = modelName(`${prediction.model_name} ${prediction.model_version}`, c);
              return (
                <li key={prediction.model_id} className="flex justify-between gap-4 py-2">
                  <span className="min-w-0">
                    {name} <span className="bt-small break-words text-mut">{version}</span>
                  </span>
                  <span className="shrink-0 font-semibold">
                    {home ? game.home.abbreviation : game.away.abbreviation} {percent(home ? prediction.p_home : prediction.p_away)}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="bt-small mt-2 text-mut">{c.games.othersNote}</p>
        </section>
      ) : null}
    </div>
  );
}

function Price({ side }: { side: SideMarketView | undefined }) {
  const { c } = useCopy();
  if (side?.best_price == null) return <span className="text-mut">{c.games.noPrice}</span>;
  return (
    <>
      <span className="font-semibold">{decimal(side.best_price)}</span>
      <span className="bt-small block text-mut">{bookName(side.best_book)}</span>
    </>
  );
}

/** Why each side does or does not deserve a bet. The same reason on both sides is said once. */
function SideReasons({ sides }: { sides: { team: string; price: SideMarketView | undefined }[] }) {
  const { c } = useCopy();
  const reasons = sides.flatMap(({ team, price }) => (price ? [{ team, reason: price.reason, text: c.games.reasons[price.reason] ?? price.reason }] : []));
  if (reasons.length === 0) return null;
  if (reasons.every(({ reason }) => reason === reasons[0].reason)) return <p className="mt-2 text-mut">{reasons[0].text}</p>;
  return (
    <ul className="mt-2 grid gap-1 text-mut">
      {reasons.map(({ team, text }) => (
        <li key={team}>
          <span className="font-semibold text-ink">{team}:</span> {text}
        </li>
      ))}
    </ul>
  );
}

function TeamInjuries({ team }: { team: TeamWeekView }) {
  const { c } = useCopy();
  return (
    <div>
      <h4 className="font-semibold">{nickname(team.abbreviation)}</h4>
      {team.injuries.entries.length ? (
        <ul className="bt-num mt-1 grid gap-1">
          {team.injuries.entries.map((entry) => (
            <li key={entry.player_name} className="flex justify-between gap-3">
              <span className="min-w-0">
                {playerName(entry.player_name)} <span className="text-mut">{c.injury[entry.status] ?? entry.status}</span>
              </span>
              {entry.impact ? <span className="shrink-0 text-mut">{c.games.impact(entry.impact.toFixed(1))}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-mut">{c.games.noInjuries}</p>
      )}
    </div>
  );
}
