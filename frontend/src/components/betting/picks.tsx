"use client";

import { nickname, pickName, REFERENCE_STRATEGY, type Selection } from "@/lib/betting/bets";
import { clock } from "@/lib/betting/format";
import type { GameView } from "@/lib/betting/games";
import { ProbabilityTrack } from "./charts";
import { useCopy } from "./useCopy";

const CHIP: Record<string, string> = {
  pending: "bg-play text-play-ink",
  won: "bg-win text-plane",
  lost: "bg-loss text-plane",
  push: "bg-track text-ink",
  void: "bg-track text-ink",
};

/** A pick in the colour of its state; once decided, the state is also written. */
export function PickChip({ selection }: { selection: Selection }) {
  const { c } = useCopy();
  const status = selection.bets[0].status;
  return (
    <span className={`inline-flex items-center px-2.5 py-1 font-semibold leading-tight ${CHIP[status] ?? CHIP.void}`}>
      {pickName(selection, selection.home, selection.away, c.common.pick)}
      {status === "pending" ? <span className="sr-only">, {c.common.result.pending}</span> : `, ${(c.common.result[status] ?? status).toLowerCase()}`}
    </span>
  );
}

/** The reference picks as chips, because they make the season balance; the rest is a count. */
function Picks({ selections }: { selections: Selection[] }) {
  const { c } = useCopy();
  const reference = selections.filter((selection) => selection.strategies.includes(REFERENCE_STRATEGY));
  const others = selections.length - reference.length;
  if (selections.length === 0) return <span className="text-mut">{c.games.noBet}</span>;
  return (
    <>
      {reference.map((selection) => (
        <PickChip key={selection.key} selection={selection} />
      ))}
      {others ? <span className="bt-small self-center text-mut">{reference.length ? c.games.alsoOthers(others) : c.games.onlyOthers(others)}</span> : null}
    </>
  );
}

/** One game in a list: when, who, how likely, and what was bet. The caller decides if it links or selects. */
export function GameLine({ game }: { game: GameView }) {
  const { c } = useCopy();
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-4 text-left xl:grid-cols-[3.5rem_11.5rem_minmax(9rem,1fr)_minmax(9rem,12.5rem)] xl:gap-x-6">
      <span className="bt-num self-start text-lg text-mut xl:self-center">{game.final ? c.games.final : clock(game.commenceTime)}</span>
      <span className="text-xl font-semibold leading-tight">
        <TeamLine name={nickname(game.away.abbreviation)} score={game.awayScore} />
        <TeamLine name={`${c.common.at} ${nickname(game.home.abbreviation)}`} score={game.homeScore} />
      </span>
      <span className="col-start-2 xl:col-start-auto">
        <ProbabilityTrack away={game.away.abbreviation} home={game.home.abbreviation} model={game.modelHome} market={game.marketHome} />
      </span>
      <span className="col-start-2 flex flex-wrap gap-1.5 xl:col-start-auto">
        <Picks selections={game.selections} />
      </span>
    </div>
  );
}

function TeamLine({ name, score }: { name: string; score: number | null }) {
  return (
    <span className="flex justify-between gap-3">
      <span>{name}</span>
      {score !== null ? <span className="bt-num">{score}</span> : null}
    </span>
  );
}
