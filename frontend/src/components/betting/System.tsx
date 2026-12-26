"use client";

import { Icon } from "@/components/icons/registry";
import { useAppShell } from "@/components/layout/shellContext";
import { usePreferences } from "@/context/PreferencesContext";
import { dashboardSummary } from "@/lib/betting/data";
import { relative } from "@/lib/betting/format";
import { jobState, systemIssues } from "@/lib/betting/status";
import { useNow, useResource } from "@/lib/betting/useResource";
import { Async, Loading, Plane } from "./ui";
import { useCopy } from "./useCopy";

const MONTHLY_CREDITS = 500;

export function System() {
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <Jobs />
      <div className="flex flex-col">
        <Credits />
        <Telegram />
        <Preferences />
      </div>
    </div>
  );
}

function Jobs() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  const now = useNow();
  const issues = summary.data ? systemIssues(summary.data, now) : [];
  const jobName = (name: string) => c.system.jobName[name] ?? name;
  return (
    <Plane level={1} title={c.system.title}>
      <Async of={summary} fallback={<Loading rows={8} height="3.5rem" slow />}>
        {({ schedules }) => (
          <>
            <div className="mt-6 flex items-start gap-3">
              <Icon name={issues.length ? "statusWarn" : "statusOk"} size={26} className="mt-0.5 shrink-0" />
              <div>
                <p className="bt-head">{issues.length ? c.system.problems(issues.length) : c.system.fine}</p>
                {issues.length ? (
                  <ul className="mt-2 grid gap-1">
                    {issues.map((issue) => (
                      <li key={`${issue.kind}|${issue.name}`}>
                        {c.system.issue[issue.kind](issue.kind === "section" ? (c.system.sections[issue.name] ?? issue.name) : jobName(issue.name))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-mut">{c.system.fineNote}</p>
                )}
              </div>
            </div>
            <h2 className="bt-head mt-10">{c.system.jobs}</h2>
            {schedules.status === "ok" ? (
              <ul className="bt-num mt-3 divide-y divide-rule border-t border-rule">
                {schedules.data.timers.map((timer) => {
                  const state = timer.service_active_state === "active" || timer.service_active_state === "activating" ? "running" : jobState(timer, now);
                  const bad = state !== "ok" && state !== "running";
                  return (
                    <li key={timer.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 md:grid-cols-[minmax(0,1fr)_12rem_11rem_6rem]">
                      <span className="font-semibold">{jobName(timer.name)}</span>
                      <span className="text-mut max-md:order-1 max-md:col-span-2">
                        {c.system.lastRun}: {timer.last_run ? relative(timer.last_run, lang, now) : c.system.never.toLowerCase()}
                      </span>
                      <span className="text-mut max-md:order-1 max-md:col-span-2">
                        {c.system.nextRun}: {!timer.next_run ? c.common.missing.toLowerCase() : Date.parse(timer.next_run) <= now ? c.system.due : relative(timer.next_run, lang, now)}
                      </span>
                      <span className={`flex items-center justify-end gap-1.5 ${bad ? "font-semibold" : "text-mut"}`}>
                        {bad ? <Icon name="statusWarn" size={18} /> : null}
                        {c.system.states[state]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-mut">{c.common.missing}</p>
            )}
          </>
        )}
      </Async>
    </Plane>
  );
}

function Credits() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  const now = useNow();
  return (
    <Plane tone="deep" title={c.system.credits}>
      <Async of={summary} fallback={<Loading rows={1} height="9rem" />}>
        {({ betting, schedules }) => {
          const left = betting.data?.odds_api_credits?.remaining;
          const capture = schedules.data?.last_capture;
          return (
            <>
              {left != null ? (
                <>
                  <p className="mt-3">
                    <span className="bt-figure block">{left}</span>
                    <span className="mt-2 block text-lg text-mut">{c.system.creditsLeft}</span>
                  </p>
                  <span aria-hidden="true" className="mt-4 block h-3 bg-track">
                    <span className="block h-full bg-ink" style={{ width: `${Math.min(100, (left / MONTHLY_CREDITS) * 100)}%` }} />
                  </span>
                </>
              ) : (
                <p className="mt-3 text-lg">{c.system.creditsUnknown}</p>
              )}
              <p className="mt-3 text-mut">{c.system.creditsNote}</p>
              <h3 className="mt-6 font-semibold">{c.system.capture}</h3>
              <p className="bt-num mt-1 text-mut">
                {capture?.captured_at
                  ? c.system.captureDetail(c.system.captureKind[capture.kind] ?? capture.kind, relative(capture.captured_at, lang, now), capture.quotes_inserted ?? 0)
                  : c.system.noCapture}
              </p>
            </>
          );
        }}
      </Async>
    </Plane>
  );
}

function Telegram() {
  const { c, lang } = useCopy();
  const summary = useResource(dashboardSummary);
  const now = useNow();
  return (
    <Plane tone="plane2" title={c.system.telegram}>
      <Async of={summary} fallback={<Loading rows={1} />}>
        {({ telegram: { status, data } }) =>
          status !== "ok" || !data ? (
            <p className="mt-2 text-mut">{c.common.missing}</p>
          ) : !data.configured ? (
            <p className="mt-2 text-mut">{c.system.telegramOff}</p>
          ) : (
            <p className="mt-2">
              <span className={data.reachable ? "" : "font-semibold"}>{data.reachable ? c.system.telegramOk : c.system.telegramBad}</span>{" "}
              <span className="text-mut">{data.last_sent_at ? c.system.telegramLast(relative(data.last_sent_at, lang, now)) : c.system.telegramNever}</span>
              {data.last_error ? <span className="bt-small mt-1 block break-words text-mut">{data.last_error}</span> : null}
            </p>
          )
        }
      </Async>
    </Plane>
  );
}

function Preferences() {
  const { c, lang } = useCopy();
  const { theme, setTheme, openShutdown } = useAppShell();
  const { setLanguage } = usePreferences();
  return (
    <Plane title={c.system.preferences} className="flex-1">
      <Choice label={c.system.theme} value={theme} onChange={setTheme} options={[["light", c.system.light], ["dark", c.system.dark]]} />
      <Choice label={c.system.language} value={lang} onChange={setLanguage} options={[["es", "Español"], ["en", "English"]]} />
      <h3 className="mt-8 font-semibold">{c.system.stop}</h3>
      <p className="mt-1 text-mut">{c.system.stopNote}</p>
      <button type="button" className="bt-button mt-3" onClick={openShutdown}>
        <Icon name="power" size={18} />
        {c.system.stopAction}
      </button>
    </Plane>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <span className="font-semibold">{label}</span>
      <span className="flex">
        {options.map(([option, text]) => (
          <button key={option} type="button" className="bt-button min-w-24" aria-pressed={option === value} onClick={() => onChange(option)}>
            {text}
          </button>
        ))}
      </span>
    </div>
  );
}
