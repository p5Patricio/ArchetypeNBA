"use client";

import type { ChallengerResponse, GainResponse } from "@/lib/api";
import { league } from "@/lib/betting/data";
import { decimal, longDate, relative, signed } from "@/lib/betting/format";
import { gateKey, verdictOf } from "@/lib/betting/models";
import { modelName } from "@/lib/betting/copy";
import { useNow, useResource } from "@/lib/betting/useResource";
import { IntervalBar, intervalScale, type Interval } from "./charts";
import { Async, Loading, Plane } from "./ui";
import { useCopy } from "./useCopy";

/** Null without a complete margin: an estimate alone says nothing about whether it is luck. */
function toInterval(gain: GainResponse | null | undefined): Interval | null {
  if (!gain || gain.ci_low == null || gain.ci_high == null) return null;
  return { mean: gain.mean, low: gain.ci_low, high: gain.ci_high, strictLow: gain.bound_low, strictHigh: gain.bound_high };
}

export function Models() {
  const { c, lang } = useCopy();
  const state = useResource(league);
  const now = useNow();
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <Plane level={1} title={c.models.title} note={c.models.lead}>
        <h2 className="bt-head mt-8">{c.models.challengers}</h2>
        <p className="mt-1 text-mut">{c.models.challengersNote}</p>
        <Async of={state} fallback={<Loading rows={3} height="7rem" />}>
          {({ challengers }) => {
            // One shared scale, so the bars of different models can be compared by eye.
            const scale = intervalScale(challengers.flatMap((item) => toInterval(item.log_loss_gain) ?? []));
            return challengers.length ? (
              <>
                <div className="bt-small mt-4 flex flex-wrap gap-x-6 gap-y-1 text-mut">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-2.5 w-7 bg-ink opacity-60" />
                    {c.models.band}
                  </span>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-1 w-7 bg-mut" />
                    {c.models.strictBand}
                  </span>
                </div>
                <ul className="mt-4 divide-y divide-rule border-t border-rule">
                  {challengers.map((item) => (
                    <Challenger key={item.model_id} item={item} scale={scale} now={now} />
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-4 text-lg">{c.models.noChallengers}</p>
            );
          }}
        </Async>
      </Plane>

      <div className="flex flex-col max-lg:-order-1">
        <Plane tone="deep" title={c.models.champion}>
          <Async of={state} fallback={<Loading rows={1} height="6rem" />}>
            {({ champion }) => {
              if (!champion) return <p className="mt-3 text-mut">{c.models.noChampion}</p>;
              const { name, version } = modelName(champion.label, c);
              return (
                <>
                  <p className="mt-3 text-[2.75rem] font-bold leading-none">
                    {name} <span className="text-xl font-normal text-mut">{version}</span>
                  </p>
                  <p className="mt-3 text-mut">{c.models.championNote(champion.final_games, Math.floor(champion.days_live ?? 0))}</p>
                </>
              );
            }}
          </Async>
        </Plane>
        <Plane tone="plane2" title={c.models.how} className="flex-1 max-lg:hidden">
          <HowToRead />
        </Plane>
      </div>

      <Plane title={c.models.history}>
        <Async of={state} fallback={<Loading rows={1} />}>
          {({ changes }) =>
            changes.length ? (
              <ul className="mt-3 divide-y divide-rule border-t border-rule">
                {changes.map((change, i) => {
                  const { name, version } = modelName(change.model, c);
                  return (
                    <li key={i} className="py-3">
                      <span className="font-semibold">{name}</span> <span className="bt-small text-mut">{version}</span>
                      <span className="block">
                        {c.models.lastDecision[change.decision] ?? change.decision}
                        {change.at ? <span className="text-mut">, {longDate(change.at, lang)}</span> : null}
                      </span>
                      <span lang="en" className="bt-small block break-words text-mut">
                        {change.reason}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-mut">{c.models.noHistory}</p>
            )
          }
        </Async>
      </Plane>
      <Plane title={c.models.proposal}>
        <Async of={state} fallback={<Loading rows={1} />}>
          {({ last_proposal: at, last_proposal_summary: summary }) =>
            at ? (
              <>
                <p className="mt-3 text-mut first-letter:uppercase">{summary ? c.models.proposalNote(longDate(at, lang)) : longDate(at, lang)}</p>
                {summary ? (
                  <p lang="en" className="mt-1 break-words">
                    {summary}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-3 text-mut">{c.models.noProposal}</p>
            )
          }
        </Async>
      </Plane>
      <Plane tone="plane2" title={c.models.how} className="lg:hidden">
        <HowToRead />
      </Plane>
    </div>
  );
}

function HowToRead() {
  const { c } = useCopy();
  return (
    <ul className="mt-3 grid max-w-[60ch] gap-3 text-mut">
      {c.models.howItems.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Challenger({ item, scale, now }: { item: ChallengerResponse; scale: number; now: number }) {
  const { c, lang } = useCopy();
  const { name, version } = modelName(item.label, c);
  const interval = toInterval(item.log_loss_gain);
  const verdict = verdictOf(item);
  const verdictText = verdict === "early" ? c.models.verdict.early(item.paired_n, item.target_n) : c.models.verdict[verdict];
  const range = (gain: Interval) => c.models.interval(signed(gain.low, 4), signed(gain.high, 4));
  const margin = toInterval(item.margin_nll_gain);
  const decision = item.last_decision ?? item.decision;
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h3 className="text-lg font-semibold">
          {name} <span className="bt-small font-normal text-mut">{version}</span>
        </h3>
        <p className="font-semibold">{verdictText}</p>
      </div>
      {interval ? (
        <div className="mt-1 grid items-center gap-x-6 sm:grid-cols-[13rem_minmax(0,1fr)]">
          <p className="bt-num text-mut">
            <span className="text-xl font-bold text-ink">{signed(interval.mean, 4)}</span>
            <span className="bt-small block">{range(interval)}</span>
          </p>
          <IntervalBar interval={interval} scale={scale} label={`${verdictText}: ${signed(interval.mean, 4)}, ${range(interval)}`} />
        </div>
      ) : null}
      <details>
        <summary className="bt-link flex min-h-11 w-fit cursor-pointer items-center font-semibold">{c.models.details}</summary>
        <dl className="bt-num grid gap-x-8 gap-y-3 pb-2 sm:grid-cols-2 xl:grid-cols-3">
          <Fact label={c.models.sample}>{item.paired_n}</Fact>
          <Fact label={c.models.days}>{item.days_live == null ? c.common.missing : Math.floor(item.days_live)}</Fact>
          <Fact label={c.models.logLoss}>
            {item.challenger_log_loss == null || item.champion_log_loss == null
              ? c.common.missing
              : c.models.logLossPair(decimal(item.challenger_log_loss, 4), decimal(item.champion_log_loss, 4))}
          </Fact>
          <Fact label={c.models.marginGain}>{margin ? `${signed(margin.mean, 4)}, ${range(margin)}` : c.common.missing}</Fact>
          <Fact label={c.models.brierGap}>{signed(item.market_brier_gap, 4)}</Fact>
          <Fact label={c.models.lastReview}>
            {item.last_evaluated_at ? `${relative(item.last_evaluated_at, lang, now)}. ${c.models.lastDecision[decision] ?? decision}.` : c.common.missing}
          </Fact>
          <Fact label={c.models.gateTitle} wide>
            {c.models.gates[gateKey(item.gate_text) ?? ""] ?? <span lang="en">{item.gate_text || c.common.missing}</span>}
          </Fact>
        </dl>
      </details>
    </li>
  );
}

function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2 xl:col-span-3" : ""}>
      <dt className="bt-small text-mut">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
