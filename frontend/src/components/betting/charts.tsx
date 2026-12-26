"use client";

import { useState, type PointerEvent } from "react";
import type { SeasonStep } from "@/lib/betting/bets";
import { percent, shortDate, signed } from "@/lib/betting/format";
import { useCopy } from "./useCopy";

/**
 * The season as steps: every game day goes from the previous balance to the new one, so one mark
 * shows both the level and the size of the night. A native range input on top makes it work with
 * mouse, finger, keyboard and screen reader.
 */
export function SeasonSteps({ steps }: { steps: SeasonStep[] }) {
  const { c, lang } = useCopy();
  const [picked, setPicked] = useState<number | null>(null);
  if (steps.length === 0) return null;

  const last = steps.length - 1;
  const index = Math.min(picked ?? last, last);
  const values = steps.flatMap((step) => [step.from, step.to]);
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const span = top - bottom || 1;
  const y = (value: number) => ((top - value) / span) * 100;
  const describe = (step: SeasonStep) => c.chart.step(shortDate(step.day, lang), signed(step.net), signed(step.to));

  const pick = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(last, Math.floor(((event.clientX - box.left) / box.width) * steps.length))));
  };

  return (
    <figure className="mt-5">
      <div
        className="relative h-30 lg:h-44 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[var(--focus-ring)]"
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
      >
        <svg aria-hidden="true" viewBox={`0 0 ${steps.length} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {picked !== null ? <rect x={index} width={1} y={0} height={100} fill="var(--rule)" /> : null}
          <line x1={0} x2={steps.length} y1={y(0)} y2={y(0)} stroke="var(--mut)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {steps.map((step, i) => {
            const height = Math.max(1.2, Math.abs(y(step.from) - y(step.to)));
            return (
              <rect key={step.day} x={i + 0.1} width={0.8} y={Math.min(y(step.from), y(step.to))} height={height} fill={step.net > 0 ? "var(--win)" : step.net < 0 ? "var(--loss)" : "var(--mut)"} />
            );
          })}
        </svg>
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          onChange={(event) => setPicked(Number(event.target.value))}
          aria-label={c.chart.season(signed(steps[last].to), steps.length)}
          aria-valuetext={describe(steps[index])}
          className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
        />
      </div>
      <figcaption className="bt-small bt-num mt-3 flex flex-wrap justify-between gap-x-4 text-mut">
        {picked === null ? (
          <>
            <span>{shortDate(steps[0].day, lang)}</span>
            <span>{shortDate(steps[last].day, lang)}</span>
          </>
        ) : (
          <span className="text-ink">{describe(steps[index])}</span>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * Chance of winning between two teams: the dot is the model, the bar is the market, and the darker
 * stretch between them is how much they disagree. The caption says the same in words.
 */
export function ProbabilityTrack({ away, home, model, market, caption = true }: { away: string; home: string; model: number | null; market: number | null; caption?: boolean }) {
  const { c } = useCopy();
  if (model === null && market === null) return <p className="bt-small text-mut">{c.common.missing}</p>;
  const homeFavoured = (model ?? market ?? 0) >= 0.5;
  const share = (value: number | null) => percent(value === null ? null : homeFavoured ? value : 1 - value);
  const x = (value: number) => `${value * 100}%`;
  return (
    <div className="bt-num min-w-0">
      <div aria-hidden="true" className="grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 font-semibold text-mut">
        <span>{away}</span>
        <span className="relative block h-2 bg-track">
          {model !== null && market !== null ? (
            <span className="absolute inset-y-0 bg-mut" style={{ left: x(Math.min(model, market)), width: x(Math.abs(model - market)) }} />
          ) : null}
          {market !== null ? <span className="absolute -inset-y-1.5 -ml-0.5 w-1 bg-mut" style={{ left: x(market) }} /> : null}
          {model !== null ? <span className="absolute top-1/2 -ml-2 size-4 -translate-y-1/2 rounded-full bg-ink" style={{ left: x(model) }} /> : null}
        </span>
        <span className="text-right">{home}</span>
      </div>
      <p className={caption ? "bt-small mt-1.5 text-mut lg:pl-12" : "sr-only"}>{c.chart.track(homeFavoured ? home : away, share(model), share(market))}</p>
    </div>
  );
}

export interface Interval {
  mean: number;
  low: number;
  high: number;
  /** Wider margin a decision has to clear. */
  strictLow?: number | null;
  strictHigh?: number | null;
}

/** Symmetric scale around zero that fits every interval drawn on it. */
export function intervalScale(intervals: Interval[]): number {
  return Math.max(...intervals.flatMap((i) => [i.low, i.high, i.strictLow ?? 0, i.strictHigh ?? 0].map(Math.abs)), 1e-9) * 1.08;
}

/** An estimate with its margin on a scale centred on zero. What matters is whether it touches zero. */
export function IntervalBar({ interval, scale, label }: { interval: Interval; scale: number; label: string }) {
  const x = (value: number) => `${((value + scale) / (2 * scale)) * 100}%`;
  const width = (low: number, high: number) => `${((high - low) / (2 * scale)) * 100}%`;
  const { mean, low, high, strictLow, strictHigh } = interval;
  return (
    <div role="img" aria-label={label} className="relative h-9 min-w-0">
      <span className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-mut" />
      {strictLow != null && strictHigh != null ? <span className="absolute top-1/2 h-1 -translate-y-1/2 bg-mut" style={{ left: x(strictLow), width: width(strictLow, strictHigh) }} /> : null}
      <span className="absolute top-1/2 h-2.5 -translate-y-1/2 bg-ink opacity-60" style={{ left: x(low), width: width(low, high) }} />
      <span className="absolute top-1/2 -ml-2 size-4 -translate-y-1/2 rounded-full bg-ink" style={{ left: x(mean) }} />
    </div>
  );
}

/** Two errors side by side from the same zero: the shorter bar is the better forecaster. */
export function ErrorBars({ rows }: { rows: { label: string; value: number; strong?: boolean }[] }) {
  const max = Math.max(...rows.map((row) => row.value), 1e-9);
  return (
    <dl className="bt-num mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className={row.strong ? "font-semibold" : "text-mut"}>{row.label}</dt>
          <dd className="flex items-center gap-3">
            <span aria-hidden="true" className="min-w-0 flex-1">
              <span className={`block h-3.5 ${row.strong ? "bg-ink" : "bg-mut"}`} style={{ width: `${(row.value / max) * 100}%` }} />
            </span>
            <span className={row.strong ? "font-semibold" : "text-mut"}>{row.value.toFixed(3)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
