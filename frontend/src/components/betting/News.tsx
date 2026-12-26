"use client";

import { useState } from "react";
import type { DashboardNewsItem } from "@/lib/api";
import { dashboardSummary } from "@/lib/betting/data";
import { clock, longDate, relative } from "@/lib/betting/format";
import { useNow, useResource } from "@/lib/betting/useResource";
import { Async, Loading, Plane } from "./ui";
import { useCopy } from "./useCopy";

const FIRST = 10;
const DAY_S = 86_400;
/** Worst first, the order a reader looks for. */
const STATUS_ORDER = ["Out", "Doubtful", "Questionable", "Probable", "Available"];

export function News() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  const now = useNow();
  const [all, setAll] = useState(false);
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <Plane level={1} title={c.news.title} note={c.news.lead}>
        <h2 className="bt-head mt-8">{c.news.headlines}</h2>
        <Async of={summary} fallback={<Loading rows={8} height="3.75rem" slow />}>
          {({ news }) => {
            const items = news.status === "ok" ? news.data.items.filter((item) => item.title && item.url) : [];
            if (items.length === 0) return <p className="mt-3 text-mut">{c.news.none}</p>;
            return (
              <>
                {news.data.fetched_at ? <p className="mt-1 text-mut">{c.news.fetched(relative(news.data.fetched_at, lang, now))}</p> : null}
                <HeadlineList items={all ? items : items.slice(0, FIRST)} />
                {!all && items.length > FIRST ? (
                  <button type="button" className="bt-button mt-4 w-full" onClick={() => setAll(true)}>
                    {c.news.showMore}
                  </button>
                ) : null}
              </>
            );
          }}
        </Async>
      </Plane>
      <div className="flex flex-col">
        <Injuries />
        <Moves />
      </div>
    </div>
  );
}

export function HeadlineList({ items }: { items: DashboardNewsItem[] }) {
  const { c, lang } = useCopy();
  const now = useNow();
  return (
    <ul className="mt-3 divide-y divide-rule border-t border-rule">
      {items.map((item) => (
        <li key={item.url}>
          <a href={item.url!} target="_blank" rel="noreferrer" className="block py-3 hover:bg-plane-2">
            <span className="font-semibold">{item.title}</span>
            <span className="bt-small block text-mut">
              {[item.source, item.published_at ? relative(item.published_at, lang, now) : null].filter(Boolean).join(", ")}
              <span className="sr-only"> ({c.news.newTab})</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Injuries() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  return (
    <Plane tone="plane2" title={c.news.injuries}>
      <Async of={summary} fallback={<Loading rows={8} />}>
        {({ injuries }) => {
          const { data } = injuries;
          if (injuries.status !== "ok" || !data?.snapshot_timestamp) return <p className="mt-3 text-mut">{c.news.noInjuries}</p>;
          return (
            <>
              <p className="mt-1 text-mut">
                {c.news.injuriesReport(`${longDate(data.snapshot_timestamp, lang)}, ${clock(data.snapshot_timestamp)}`)}
                {(data.age_seconds ?? 0) > DAY_S ? ` ${c.news.injuriesOld}` : ""}
              </p>
              {data.notable.length ? (
                <>
                  <h3 className="mt-5 text-lg font-semibold">{c.news.notable}</h3>
                  <ul className="mt-2 divide-y divide-rule border-t border-rule">
                    {data.notable.map((entry) => (
                      <li key={`${entry.player}|${entry.team}`} className="flex justify-between gap-4 py-2">
                        <span className="min-w-0">
                          <span className="font-semibold">{entry.player}</span> <span className="bt-small text-mut">{entry.team}</span>
                        </span>
                        <span className="shrink-0">{c.injury[entry.status] ?? entry.status}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <details className="mt-3">
                <summary className="bt-link flex min-h-11 w-fit cursor-pointer items-center font-semibold">{c.news.byTeam}</summary>
                <ul className="divide-y divide-rule border-t border-rule">
                  {data.teams.map((team) => (
                    <li key={team.team} className="flex flex-wrap justify-between gap-x-4 py-2">
                      <span className="font-semibold">{team.team}</span>
                      <span className="bt-num text-mut">
                        {STATUS_ORDER.filter((status) => team.counts[status])
                          .map((status) => `${team.counts[status]} ${c.injury[status]}`)
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </>
          );
        }}
      </Async>
    </Plane>
  );
}

function Moves() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  return (
    <Plane title={c.news.moves} note={c.news.movesNote} className="flex-1">
      <Async of={summary} fallback={<Loading rows={3} />}>
        {({ roster_moves: moves }) => {
          if (moves.status !== "ok" || !moves.data) return <p className="mt-3">{c.news.noMovesData}</p>;
          const { events, previous_snapshot: from, latest_snapshot: to, related_news: related } = moves.data;
          return (
            <>
              {events.length ? (
                <ul className="mt-3 divide-y divide-rule border-t border-rule">
                  {events.map((event) => (
                    <li key={event.player_id} className="py-2.5">
                      <span className="font-semibold">{event.player}</span>{" "}
                      <span className="text-mut">
                        {c.news.from} {event.from_team ?? c.news.noTeam} {c.news.to} {event.to_team ?? c.news.noTeam}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3">{c.news.noMoves(longDate(from, lang), longDate(to, lang))}</p>
              )}
              {related.length ? (
                <details className="mt-2">
                  <summary className="bt-link flex min-h-11 w-fit cursor-pointer items-center font-semibold">{c.news.related}</summary>
                  <HeadlineList items={related.filter((item) => item.title && item.url)} />
                </details>
              ) : null}
            </>
          );
        }}
      </Async>
    </Plane>
  );
}
