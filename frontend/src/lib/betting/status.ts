import type { DashboardSummaryResponse } from "@/lib/api";

export type SystemIssue = {
  kind: "job_failed" | "job_late" | "job_stopped" | "section" | "telegram";
  name: string;
};

/** A job is late when its own next run passed this long ago. */
const LATE_AFTER_MS = 30 * 60_000;

const DATA_SECTIONS = ["games", "betting", "predictions", "models", "injuries", "roster_moves", "news"] as const;

type Timer = DashboardSummaryResponse["schedules"]["data"]["timers"][number];

export function jobState(timer: Timer, now: number): "ok" | "job_failed" | "job_late" | "job_stopped" {
  if (timer.status !== "ok" || timer.timer_active_state === "inactive" || timer.timer_active_state === "failed") return "job_stopped";
  if (timer.last_result && timer.last_result !== "success") return "job_failed";
  if (timer.next_run && now - Date.parse(timer.next_run) > LATE_AFTER_MS) return "job_late";
  return "ok";
}

/** Everything the reader may have to act on, worst first within each group. */
export function systemIssues(summary: DashboardSummaryResponse, now: number): SystemIssue[] {
  const issues: SystemIssue[] = [];
  if (summary.schedules.status === "ok") {
    for (const timer of summary.schedules.data.timers) {
      const state = jobState(timer, now);
      if (state !== "ok") issues.push({ kind: state, name: timer.name });
    }
  } else {
    issues.push({ kind: "section", name: "schedules" });
  }
  for (const name of DATA_SECTIONS) {
    if (summary[name].status !== "ok") issues.push({ kind: "section", name });
  }
  const telegram = summary.telegram;
  if (telegram.status === "ok" && telegram.data.configured && !telegram.data.reachable) {
    issues.push({ kind: "telegram", name: "telegram" });
  }
  return issues;
}
