"use client";

import { useRef, useState } from "react";
import { runPropsAnalysis, type PropItem, type TodayPropsResponse } from "@/lib/api";
import { dashboardSummary, paperSummary, storedProps } from "@/lib/betting/data";
import { decimal, integer, percent, relative, signed } from "@/lib/betting/format";
import { filterProps, PROP_SORTS, PROP_STATS, propSide, statOf, type PropSort, type PropStat } from "@/lib/betting/props";
import { useQueryState } from "@/lib/betting/useQueryState";
import { storeResource, useNow, useResource } from "@/lib/betting/useResource";
import { Async, Loading, Plane } from "./ui";
import { useCopy } from "./useCopy";

export function Props() {
  const { c } = useCopy();
  const slate = useResource(storedProps);
  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col">
      <Plane level={1} title={c.props.title}>
        <Notice />
        <Async of={slate} fallback={<Loading rows={6} />}>
          {(data) => (data.items.length ? <Lines data={data} /> : <Empty data={data} />)}
        </Async>
      </Plane>
    </div>
  );
}

/** Always on the page: nobody should read these lines as advice. */
function Notice() {
  const { c, lang } = useCopy();
  const shadow = useResource(paperSummary).data?.props_shadow;
  return (
    <div role="note" className="mt-4 max-w-[68ch] bg-plane-2 p-4">
      <p className="font-semibold">{c.props.notice}</p>
      {shadow?.brier_model != null && shadow.brier_book != null ? (
        <p className="bt-num mt-1 text-mut">{c.props.noticeNumbers(decimal(shadow.brier_model, 3), decimal(shadow.brier_book, 3), integer(shadow.n, lang))}</p>
      ) : null}
    </div>
  );
}

function Empty({ data }: { data: TodayPropsResponse }) {
  const { c } = useCopy();
  const reason =
    data.baselines_available === false ? c.props.noBaselines : data.odds_source.toLowerCase().includes("sin líneas en vivo") ? c.props.noLines : c.props.none;
  return (
    <div className="mt-8 max-w-[68ch]">
      <p className="text-lg">{reason}</p>
      <p className="mt-1 text-mut">{c.props.noneNote}</p>
      <Analyze />
    </div>
  );
}

/** The only control on the site that spends credits, so it always asks first. */
function Analyze() {
  const { c } = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [telegram, setTelegram] = useState(true);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ quota: boolean; detail: string } | null>(null);
  const credits = useResource(dashboardSummary).data?.betting.data?.odds_api_credits?.remaining;

  const run = async () => {
    dialog.current?.close();
    setRunning(true);
    setFailure(null);
    try {
      storeResource(storedProps, await runPropsAnalysis({ send_telegram: telegram }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setFailure({ quota: /429|quota|credit|insufficient/i.test(detail), detail });
    } finally {
      setRunning(false);
    }
  };

  // Leaving costs nothing, so the focus starts there and not on the option that spends credits.
  const open = () => {
    dialog.current?.showModal();
    cancel.current?.focus();
  };

  return (
    <div className="mt-5">
      <button type="button" className="bt-button" disabled={running} onClick={open}>
        {running ? c.props.analyzing : c.props.analyze}
      </button>
      {failure ? (
        <div role="alert" className="mt-4 bg-plane-2 p-4">
          <p className="font-semibold">{failure.quota ? c.props.quota : c.props.analyzeFailed}</p>
          <p className="bt-small mt-1 break-words text-mut">{failure.detail}</p>
        </div>
      ) : null}
      <dialog ref={dialog} className="bt-dialog p-6 lg:p-8" aria-labelledby="analyze-title" onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}>
        <h2 id="analyze-title" className="bt-head">
          {c.props.confirmTitle}
        </h2>
        <p className="mt-3">
          {c.props.confirmBody} {credits != null ? <strong>{c.props.remaining(credits)}</strong> : null}
        </p>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-[var(--ink)]" checked={telegram} onChange={(event) => setTelegram(event.target.checked)} />
          {c.props.telegram}
        </label>
        <div className="mt-5 flex flex-wrap gap-3">
          <button ref={cancel} type="button" className="bt-button" onClick={() => dialog.current?.close()}>
            {c.props.cancel}
          </button>
          <button type="button" className="bt-button" data-strong="" onClick={run}>
            {c.props.confirm}
          </button>
        </div>
      </dialog>
    </div>
  );
}

function Lines({ data }: { data: TodayPropsResponse }) {
  const { c, lang } = useCopy();
  const now = useNow();
  const { get, set } = useQueryState();
  const pick = <T extends string>(allowed: readonly T[], value: string | null) => allowed.find((item) => item === value?.toUpperCase()) ?? allowed[0];
  const stat: PropStat = pick(PROP_STATS, get("cat"));
  const sort: PropSort = pick(PROP_SORTS, get("sort"));
  const onlyValue = get("val") === "1" || get("val") === "true";
  // The text field answers at once; the address follows when typing stops.
  const [search, setSearch] = useState(get("q") ?? "");
  const timer = useRef<number | undefined>(undefined);
  const items = filterProps(data.items, { stat, sort, onlyValue, search });
  return (
    <>
      <p className="mt-5 text-mut">
        {data.generated_at ? c.props.made(relative(data.generated_at, lang, now)) : null} {data.stale ? c.props.stale : null}{" "}
        {data.injury_report?.available === false ? c.props.noInjuries : null}
      </p>
      <Analyze />
      <div className="mt-6 flex flex-wrap gap-2">
        <input
          type="search"
          className="bt-field w-full sm:w-64"
          aria-label={c.props.search}
          placeholder={c.props.search}
          value={search}
          onChange={(event) => {
            const text = event.target.value;
            setSearch(text);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => set({ q: text.trim() || null }), 300);
          }}
        />
        <select className="bt-field" aria-label={c.props.stat} value={stat} onChange={(event) => set({ cat: event.target.value === "ALL" ? null : event.target.value })}>
          {PROP_STATS.map((value) => (
            <option key={value} value={value}>
              {c.props.stats[value]}
            </option>
          ))}
        </select>
        <select className="bt-field" aria-label={c.props.sort} value={sort} onChange={(event) => set({ sort: event.target.value === "EV_DESC" ? null : event.target.value })}>
          {PROP_SORTS.map((value) => (
            <option key={value} value={value}>
              {c.props.sorts[value]}
            </option>
          ))}
        </select>
        <button type="button" className="bt-button" aria-pressed={onlyValue} onClick={() => set({ val: onlyValue ? null : "1" })}>
          {c.props.onlyValue}
        </button>
      </div>
      <p role="status" className="bt-small bt-num mt-3 text-mut">
        {c.props.shown(items.length, data.items.length)}
      </p>
      {items.length ? (
        <ul className="mt-3 divide-y divide-rule border-t border-rule">
          {items.map((item) => (
            <Line key={`${item.player_name}|${item.stat_type}|${item.line}|${item.bookmaker}`} item={item} />
          ))}
        </ul>
      ) : (
        <p className="mt-4">
          {c.props.noneFiltered}{" "}
          <button
            type="button"
            className="bt-link cursor-pointer font-semibold"
            onClick={() => {
              setSearch("");
              set({ q: null, cat: null, val: null });
            }}
          >
            {c.props.clear}
          </button>
        </p>
      )}
    </>
  );
}

function Line({ item }: { item: PropItem }) {
  const { c } = useCopy();
  const side = propSide(item);
  const stat = statOf(item.stat_type);
  return (
    <li className="bt-num py-4">
      <div className="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-center">
        <div>
          <p className="text-lg font-semibold">
            {item.player_name} <span className="font-normal text-mut">{item.team}</span>
          </p>
          <p>
            {side.under ? c.props.under : c.props.over} {item.line} {(stat ? c.props.stats[stat] : item.stat_type).toLowerCase()}
          </p>
        </div>
        <p className="text-mut">{c.props.expects(item.projected_mean.toFixed(1), item.projected_p10.toFixed(1), item.projected_p90.toFixed(1))}</p>
        <dl className="grid grid-cols-4 gap-x-5 text-right max-lg:text-left">
          {[
            [c.props.probability, percent(side.model)],
            [c.props.fair, percent(side.book)],
            [c.props.price, decimal(side.price)],
            [c.props.ev, `${signed(item.expected_value_pct)}%`],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="bt-small text-mut">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {item.reasoning ? (
        <details>
          <summary className="bt-link flex min-h-11 w-fit cursor-pointer items-center font-semibold">{c.props.why}</summary>
          <p className="max-w-[72ch] pb-1 text-mut">{item.reasoning}</p>
        </details>
      ) : null}
    </li>
  );
}
