"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Badge, type StatusTone } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/icons/registry";
import { LineAreaChart, DivergingBarChart, type ChartDatum } from "@/components/charts";
import SplitText from "@/components/reactbits/SplitText";
import Counter from "@/components/reactbits/Counter";
import MagicBento, { type MagicBentoItem } from "@/components/reactbits/MagicBento";
import CometDial from "@/components/reactbits/CometDial";
import type { translations } from "@/lib/translations";
import {
  getDashboardSummary,
  type DashboardLeagueEntry,
  type DashboardNewsItem,
  type DashboardStrategy,
  type DashboardSection,
  type DashboardSummaryResponse,
} from "@/lib/api";

type Summary = DashboardSummaryResponse;
type SectionStatus = DashboardSection<unknown>["status"] | undefined;
type Translate = (key: keyof typeof translations.es, params?: Record<string, string | number>) => string;
const EMPTY_STRATEGIES: DashboardStrategy[] = [];

const strategyTranslation: Record<string, string> = {
  flat: "strategy_flat",
  kelly_fractional: "strategy_kelly_fractional",
  kelly_shrunk: "strategy_kelly_shrunk",
  market_edge: "strategy_market_edge",
  calibrated: "strategy_calibrated",
  line_move: "strategy_line_move",
};
const roleTranslation: Record<string, string> = {
  champion: "dashboard_role_champion",
  challenger: "dashboard_role_challenger",
};
const decisionTranslation: Record<string, string> = {
  promote: "dashboard_decision_promote",
  keep: "dashboard_decision_keep",
  retire: "dashboard_decision_retire",
};
const marketTranslation: Record<string, string> = {
  h2h: "dashboard_market_h2h",
  spreads: "dashboard_market_spreads",
  totals: "dashboard_market_totals",
};
const injuryStatusTranslation: Record<string, string> = {
  out: "dashboard_injury_status_out",
  doubtful: "dashboard_injury_status_doubtful",
};
const sideTranslation: Record<string, string> = {
  home: "dashboard_side_home",
  away: "dashboard_side_away",
};

function formatNumber(value: number, language: string, digits = 2) {
  return new Intl.NumberFormat(language === "es" ? "es-MX" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatPercent(value: number, language: string) {
  return `${value > 0 ? "+" : ""}${formatNumber(value * 100, language)}%`;
}

function formatDate(value: string | null | undefined, language: string, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(language === "es" ? "es-MX" : "en-US", options ?? {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function timeAgo(value: string | null | undefined, now: number, language: "es" | "en", t: Translate) {
  if (!value) return "—";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "—";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return t("dashboard_just_now");
  if (minutes < 60) return t("dashboard_minutes_ago", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("dashboard_hours_ago", { count: hours });
  return t("dashboard_days_ago", { count: Math.floor(hours / 24) });
}

function translatedStrategy(strategy: string, t: Translate) {
  const key = strategyTranslation[strategy];
  return key ? t(key as keyof typeof translations.es) : strategy.replaceAll("_", " ");
}

function translatedValue(value: string, dictionary: Record<string, string>, t: Translate) {
  const key = dictionary[value.toLowerCase()];
  return key ? t(key as keyof typeof translations.es) : value;
}

function formatInjuryReason(reason: string | null | undefined) {
  if (!reason) return null;
  return reason
    .replace(/^Injury\/Illness\s*-\s*/i, "")
    // Only spaced or section dashes are separators; keep compounds like "Two-Way".
    .replace(/\s+-\s*|\s*-\s+/g, " · ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

function RetryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:border-accent/50 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {label}
    </button>
  );
}

function SectionBody({
  loading,
  failed,
  status,
  retry,
  t,
  children,
}: {
  loading: boolean;
  failed: boolean;
  status: SectionStatus;
  retry: () => void;
  t: Translate;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div className="space-y-3" aria-label={t("dashboard_loading")}>
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-10 w-5/6" />
      </div>
    );
  }
  if (failed || status === "error") {
    return (
      <ErrorState
        title={t("dashboard_error_title")}
        description={t("dashboard_error_description")}
        action={<RetryButton label={t("dashboard_retry")} onClick={retry} />}
      />
    );
  }
  if (status === "unavailable") {
    return <EmptyState title={t("dashboard_unavailable_title")} description={t("dashboard_unavailable_description")} />;
  }
  return children;
}

function Empty({ text, t, icon = "analytics" }: { text: keyof typeof translations.es; t: Translate; icon?: "analytics" | "games" | "news" | "injuries" | "pendingBets" | "marketEdges" }) {
  return <EmptyState title={t("dashboard_empty_title")} description={t(text)} icon={icon} />;
}

function SignedMetric({ value, language, suffix = "" }: { value: number | null | undefined; language: string; suffix?: string }) {
  if (value == null || !Number.isFinite(value)) return <span>—</span>;
  const tone = value > 0 ? "text-success" : value < 0 ? "text-danger" : "text-text-secondary";
  const cue = value > 0 ? "↑" : value < 0 ? "↓" : "•";
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${tone}`}>
      <span aria-hidden="true">{cue}</span>
      <span>{value > 0 ? "+" : ""}{formatNumber(value, language)}{suffix}</span>
    </span>
  );
}

function CardFrame({
  title,
  icon,
  href,
  label,
  children,
}: {
  title: string;
  icon: IconName;
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      icon={icon}
      action={{ href, label }}
      className="flex h-full min-h-0 flex-col"
      contentClassName="scrollbar-thin min-h-0 flex-1 overflow-y-auto"
    >
      {children}
    </Card>
  );
}

function strategyName(value: string, t: Translate) {
  return translatedStrategy(value, t);
}

function LeagueEntry({ entry, target, t }: { entry: DashboardLeagueEntry; target: number; t: Translate }) {
  const paired = entry.paired_n;
  const isChampion = entry.role.toLowerCase() === "champion";
  const progress = paired == null ? null : Math.max(0, Math.min(100, (paired / Math.max(1, target)) * 100));
  const gateText = paired == null
    ? isChampion ? t("dashboard_model_reference") : t("dashboard_gate_not_evaluated")
    : t("dashboard_gate_progress", { count: paired, target });
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-2/70 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text-primary">{entry.label}</p>
          <p className="mt-1 text-xs text-text-muted">{translatedValue(entry.role, roleTranslation, t)}</p>
        </div>
        {entry.decision ? (
          <Badge tone={entry.decision === "promote" ? "ok" : "unavailable"}>
            {translatedValue(entry.decision, decisionTranslation, t)}
          </Badge>
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-text-secondary">
        <span>{gateText}</span>
        <span className="tabular-nums">{t("dashboard_model_stats", { count: entry.predictions, days: Math.round(entry.days_live) })}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        {progress != null ? <div className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${progress}%` }} /> : null}
      </div>
    </div>
  );
}

function ScheduleCountdown({ nextRun, now, locale, unavailable, t }: { nextRun: string | null; now: number | null; locale: string; unavailable: string; t: Translate }) {
  if (!nextRun || now == null) return <span className="text-xs text-text-muted">{unavailable}</span>;
  const target = new Date(nextRun).getTime();
  if (!Number.isFinite(target)) return <span className="text-xs text-text-muted">{unavailable}</span>;
  const seconds = Math.max(0, Math.floor((target - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const isLong = hours > 0;
  const value = isLong ? hours : Math.floor(seconds / 60);
  const trailing = isLong ? Math.floor(seconds / 60) % 60 : seconds % 60;
  return (
    <span aria-label={isLong ? t("dashboard_countdown_hours_aria", { hours, minutes: trailing }) : t("dashboard_countdown_minutes_aria", { minutes: value, seconds: trailing })}>
      <Counter
        value={value}
        locale={locale}
        minDigits={2}
        suffix={`:${String(trailing).padStart(2, "0")}`}
        fontSize="1rem"
        fontWeight={700}
        motionBlur={false}
        intro={false}
        className="text-text-primary"
      />
    </span>
  );
}

function NewsItem({ item, now, language, t }: { item: DashboardNewsItem; now: number; language: "es" | "en"; t: Translate }) {
  return (
    <article className="border-b border-border-subtle py-3 last:border-0 last:pb-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2 text-[10px] text-text-muted">
        <span className="font-semibold text-text-secondary">{item.source || "—"}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.published_at ?? undefined}>{timeAgo(item.published_at, now, language, t)}</time>
      </div>
      {item.url ? (
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-sm font-semibold leading-5 text-text-primary hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {item.title || "—"} <span aria-hidden="true">↗</span>
        </a>
      ) : <p className="mt-1 text-sm font-semibold leading-5 text-text-primary">{item.title || "—"}</p>}
      {item.tags.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.tags.slice(0, 3).map((tag) => <Badge key={`${item.title}-${tag}`} tone="unavailable" className="px-2 py-0.5 text-[10px]">{tag}</Badge>)}
        </div>
      ) : null}
    </article>
  );
}

export default function DashboardHome() {
  const { t, language } = usePreferences();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestFailed, setRequestFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState<number | null>(null);
  const [minEdge, setMinEdge] = useState(2);

  const loadSummary = useCallback(() => {
    setLoading(true);
    setRequestFailed(false);
    getDashboardSummary()
      .then((result) => setSummary(result))
      .catch(() => {
        setSummary(null);
        setRequestFailed(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // Load data from the API after mount; state updates occur as the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSummary();
  }, [loadSummary, refresh]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const retry = useCallback(() => setRefresh((value) => value + 1), []);
  const locale = language === "es" ? "es-MX" : "en-US";
  const generatedAt = summary?.generated_at ?? null;
  const strategies = summary?.betting.data.strategies ?? EMPTY_STRATEGIES;
  const flatStrategy = strategies.find((item) => item.strategy === "flat");
  const clv = summary?.betting.data.pinnacle_clv;
  const skill = summary?.betting.data.champion_skill;
  const credits = summary?.betting.data.odds_api_credits?.remaining;
  const tick = summary?.schedules.data.timers?.find((timer) => timer.name === "nba-tick");
  const tickHealthy = tick?.status === "ok" && tick.timer_active_state === "active" && tick.last_result === "success";
  const tickUnknown = !tick || summary?.schedules.status !== "ok" || tick.status !== "ok" || !tick.last_result;
  const roiData = useMemo<ChartDatum[]>(
    () => strategies.filter((strategy) => strategy.roi != null).map((strategy) => ({ label: strategyName(strategy.strategy, t), value: strategy.roi as number })),
    [strategies, t],
  );
  const strategySeries = summary?.betting.data.bankroll_series ?? {};
  const seriesEntries = Object.entries(strategySeries).filter(([, points]) => points.length > 0);
  const scheduledTimers = summary?.schedules.data.timers ?? [];
  const clvIsSignificant = clv?.mean != null && clv.se != null && clv.se > 0 && Math.abs(clv.mean) >= 2 * clv.se;
  const brierDetail = skill?.brier_market == null ? undefined : `${t("dashboard_brier_market")} ${formatNumber(skill.brier_market, language, 4)}`;
  const edges = useMemo(() => summary?.predictions.data.edges ?? [], [summary]);
  const visibleEdges = useMemo(() => edges.filter((edge) => edge.edge * 100 >= minEdge), [edges, minEdge]);

  const bentoStyle = {
    "--mb-surface": "transparent",
    "--mb-shadow": "none",
    "--mb-edge": "transparent",
    "--mb-highlight": "transparent",
    "--mb-ink": "var(--text-primary)",
    "--mb-muted": "var(--text-secondary)",
    "--mb-line": "var(--border-subtle)",
    "--mb-focus": "var(--focus-ring)",
    "--mb-glow-alpha": 0.22,
  } as CSSProperties;

  const kpiItems: MagicBentoItem[] = [
    {
      id: "kpi-bankroll",
      colSpan: 1,
      rowSpan: 1,
      content: (
        <div className="h-full min-w-0" title={t("dashboard_roi_help")}>
          <StatTile
            label={t("dashboard_bankroll")}
            value={loading ? <Skeleton className="h-8 w-28" /> : flatStrategy?.bankroll == null ? "—" : `${formatNumber(flatStrategy.bankroll, language)} u`}
            icon="bankroll"
            detail={loading ? undefined : `${t("dashboard_pnl")}: ${flatStrategy?.pnl_units == null ? "—" : `${flatStrategy.pnl_units > 0 ? "+" : ""}${formatNumber(flatStrategy.pnl_units, language)} u`}`}
            trend={!loading && flatStrategy?.pnl_units != null ? {
              value: `${flatStrategy.pnl_units > 0 ? "↑ +" : flatStrategy.pnl_units < 0 ? "↓ " : "• "}${formatNumber(flatStrategy.pnl_units, language)} u`,
              tone: flatStrategy.pnl_units > 0 ? "positive" : flatStrategy.pnl_units < 0 ? "negative" : "neutral",
            } : undefined}
            href="/paper"
            className="h-full"
          />
        </div>
      ),
    },
    {
      id: "kpi-roi",
      colSpan: 1,
      rowSpan: 1,
      content: (
        <div className="h-full min-w-0" title={t("dashboard_roi_help")}>
          <StatTile
            label={t("dashboard_roi")}
            value={loading ? <Skeleton className="h-8 w-24" /> : flatStrategy?.roi == null ? "—" : <SignedMetric value={flatStrategy.roi * 100} language={language} suffix="%" />}
            icon="betting"
            detail={t("dashboard_roi_help")}
            href="/paper"
            className="h-full"
          />
        </div>
      ),
    },
    {
      id: "kpi-clv",
      colSpan: 1,
      rowSpan: 1,
      content: (
        <div className="h-full min-w-0" title={t("dashboard_clv_help")}>
          <StatTile
            label={t("dashboard_clv")}
            value={loading ? <Skeleton className="h-8 w-24" /> : clv?.mean == null ? "—" : <SignedMetric value={clv.mean * 100} language={language} suffix="%" />}
            icon="clv"
            detail={loading ? undefined : clv?.mean == null || clv.se == null
              ? t("dashboard_not_available")
              : `${t("dashboard_standard_error", { value: formatPercent(clv.se, language) })} · ${t("dashboard_sample", { count: clv.n })} · ${t(clvIsSignificant ? "dashboard_signal_hint" : "dashboard_not_significant")}`}
            href="/paper"
            className="h-full"
          />
        </div>
      ),
    },
    {
      id: "kpi-credits",
      colSpan: 1,
      rowSpan: 1,
      content: (
        <div className="h-full min-w-0">
          <StatTile
            label={t("dashboard_credits")}
            value={loading ? <Skeleton className="h-8 w-20" /> : credits == null ? "—" : formatNumber(credits, language, 0)}
            icon="schedule"
            detail={credits == null && !loading ? t("dashboard_not_available") : undefined}
            href="/betting"
            className="h-full"
          />
        </div>
      ),
    },
    {
      id: "kpi-brier",
      colSpan: 1,
      rowSpan: 1,
      content: (
        <div className="h-full min-w-0" title={t("dashboard_brier_help")}>
          <StatTile
            label={t("dashboard_brier")}
            value={loading ? <Skeleton className="h-8 w-20" /> : skill?.brier_model == null ? "—" : formatNumber(skill.brier_model, language, 4)}
            icon="models"
            detail={loading ? undefined : brierDetail ?? t("dashboard_not_available")}
            href="/league"
            className="h-full"
          />
        </div>
      ),
    },
  ];

  const cardItems: MagicBentoItem[] = [
    {
      id: "games",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_games")} icon="games" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.games.status} retry={retry} t={t}>
            {summary?.games.data.games?.length ? (
              <div className="space-y-3">
                {summary.games.data.games.slice(0, 6).map((game) => {
                  const prediction = game.champion_prediction;
                  const market = game.market;
                  return (
                    <article key={game.id} className="rounded-xl border border-border-subtle bg-surface-2/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-text-primary">{game.away_team.abbreviation} <span className="text-text-muted">@</span> {game.home_team.abbreviation}</h3>
                        <time className="text-[11px] tabular-nums text-text-muted" dateTime={game.commence_time}>{formatDate(game.commence_time, language)}</time>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-text-muted">{t("dashboard_model")}{prediction ? ` · ${prediction.model_name}` : ""}</p>
                          {prediction ? <p className="mt-1 tabular-nums text-text-primary">{game.away_team.abbreviation} {formatPercent(prediction.away_prob, language)} <span className="text-text-muted">·</span> {game.home_team.abbreviation} {formatPercent(prediction.home_prob, language)}</p> : <p className="mt-1 text-text-muted">{t("dashboard_no_prediction")}</p>}
                        </div>
                        <div>
                          <p className="text-text-muted">{t("dashboard_market")}{market ? ` · ${market.book}` : ""}</p>
                          {market ? <p className="mt-1 tabular-nums text-text-primary">{game.away_team.abbreviation} {formatPercent(market.away_prob, language)} <span className="text-text-muted">·</span> {game.home_team.abbreviation} {formatPercent(market.home_prob, language)}</p> : <p className="mt-1 text-text-muted">{t("dashboard_no_market")}</p>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : <Empty text="dashboard_empty_games" t={t} icon="games" />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "edges",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_edges")} icon="marketEdges" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.predictions.status} retry={retry} t={t}>
            <div className="flex min-w-0 flex-col gap-4 lg:flex-row">
              <div className="flex shrink-0 flex-col items-center gap-2 self-start rounded-xl border border-border-subtle bg-surface-2/60 p-3">
                <p className={`bento-autohide max-w-32 text-center text-[11px] font-semibold leading-4 ${edges.length ? "text-text-secondary" : "text-text-muted"}`} title={t("dashboard_min_edge_help")}>{t("dashboard_min_edge")}</p>
                <CometDial
                  value={minEdge}
                  onChange={setMinEdge}
                  min={0}
                  max={10}
                  step={0.5}
                  unit="pp"
                  label={t("dashboard_min_edge")}
                  size={104}
                  accent="#f97316"
                  ink="var(--text-primary)"
                  disabled={edges.length === 0}
                />
                <p className="text-center text-[10px] tabular-nums text-text-muted">{t("dashboard_edges_shown", { count: visibleEdges.length, total: edges.length })}</p>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                {edges.length ? (
                  visibleEdges.length ? visibleEdges.slice(0, 5).map((edge, index) => (
                    <article key={`${edge.game_id}-${edge.side}-${index}`} className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-surface-2/60 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text-primary">{edge.matchup}</p>
                        <p className="mt-1 text-[11px] leading-4 text-text-muted">
                          {translatedValue(edge.side, sideTranslation, t)} · {t("dashboard_model")} {formatPercent(edge.model_prob, language)} · {t("dashboard_market")} {formatPercent(edge.market_prob, language)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[10px] text-text-muted">{t("dashboard_edge")}</p>
                        <SignedMetric value={edge.edge * 100} language={language} suffix="%" />
                      </div>
                    </article>
                  )) : (
                    <EmptyState
                      title={t("dashboard_empty_title")}
                      description={t("dashboard_edges_none_filtered", { value: formatNumber(minEdge, language, 1) })}
                      icon="marketEdges"
                    />
                  )
                ) : (
                  <p className="max-w-prose text-sm leading-6 text-text-secondary">{t("dashboard_edges_no_market")}</p>
                )}
              </div>
            </div>
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "betting",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_betting")} icon="bankroll" href="/paper" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.betting.status} retry={retry} t={t}>
            {seriesEntries.length ? (
              <div className="space-y-5">
                <p className="text-xs text-text-secondary">{t("dashboard_chart_pnl")}</p>
                {seriesEntries.slice(0, 4).map(([strategy, points]) => {
                  const chartData = points.map((point, index) => ({
                    label: `${formatDate(point.settled_at, language, { month: "numeric", day: "numeric" })} ${index + 1}`,
                    value: point.cumulative_profit_units,
                  }));
                  return (
                    <div key={strategy} className="border-t border-border-subtle pt-3 first:border-0 first:pt-0">
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-text-primary">{strategyName(strategy, t)}</span>
                        <SignedMetric value={points[points.length - 1]?.cumulative_profit_units} language={language} />
                      </div>
                      <LineAreaChart data={chartData} variant="area" height={150} ariaLabel={`${t("dashboard_chart_pnl")} · ${strategyName(strategy, t)}`} tableLabel={`${t("dashboard_chart_pnl")} · ${strategyName(strategy, t)}`} formatValue={(value) => `${value > 0 ? "+" : ""}${formatNumber(value, language)} u`} />
                    </div>
                  );
                })}
              </div>
            ) : <Empty text="dashboard_empty_chart" t={t} />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "pending-bets",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_pending_bets")} icon="pendingBets" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.predictions.status} retry={retry} t={t}>
            {summary?.predictions.data.upcoming_bets?.length ? (
              <div className="space-y-2">
                {summary.predictions.data.upcoming_bets.slice(0, 6).map((bet) => (
                  <article key={bet.id} className="rounded-xl border border-border-subtle bg-surface-2/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="min-w-0 truncate text-sm font-semibold text-text-primary">{bet.matchup}</h3>
                      <Badge tone="unavailable">{t("dashboard_bet_placed")}</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-text-secondary">
                      {strategyName(bet.strategy, t)} · {translatedValue(bet.side, sideTranslation, t)} · {translatedValue(bet.market, marketTranslation, t)}
                    </p>
                    <p className="mt-2 text-[11px] tabular-nums text-text-muted">{formatNumber(bet.stake_units, language)} u · {bet.book || "—"} · {formatDate(bet.commence_time, language)}</p>
                  </article>
                ))}
              </div>
            ) : <Empty text="dashboard_empty_bets" t={t} icon="pendingBets" />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "strategies",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_strategies")} icon="predictions" href="/paper" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.betting.status} retry={retry} t={t}>
            {roiData.length ? <DivergingBarChart data={roiData} ariaLabel={t("dashboard_section_strategies")} tableLabel={t("dashboard_section_strategies")} formatValue={(value) => formatPercent(value, language)} /> : <Empty text="dashboard_empty_chart" t={t} />}
            <p className="bento-autohide mt-3 text-xs leading-5 text-text-muted">{t("dashboard_roi_help")}</p>
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "models",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_models")} icon="models" href="/league" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.models.status} retry={retry} t={t}>
            {summary?.models.data.champion || summary?.models.data.challengers?.length ? (
              <div className="space-y-4">
                {summary.models.data.champion ? (
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-accent">{t("dashboard_model_champion")}</p>
                    <LeagueEntry entry={summary.models.data.champion} target={summary.models.data.min_games} t={t} />
                  </div>
                ) : null}
                {summary.models.data.challengers?.length ? (
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-text-muted">{t("dashboard_model_challengers")}</p>
                    <div className="space-y-2">
                      {summary.models.data.challengers.slice(0, 4).map((entry) => <LeagueEntry key={entry.model_id} entry={entry} target={summary.models.data.min_games} t={t} />)}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : <Empty text="dashboard_empty_models" t={t} />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "injuries",
      colSpan: 1,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_injuries")} icon="injuries" href="/props" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.injuries.status} retry={retry} t={t}>
            {summary?.injuries.data.notable?.length ? (
              <div>
                <p className="bento-autohide mb-3 text-xs text-text-muted">
                  {summary.injuries.data.age_seconds == null || now == null
                    ? t("dashboard_not_available")
                    : t("dashboard_snapshot_age", { age: timeAgo(new Date(now - summary.injuries.data.age_seconds * 1000).toISOString(), now, language, t) })}
                </p>
                <ul className="space-y-2">
                  {summary.injuries.data.notable.slice(0, 6).map((injury, index) => {
                    const status = injury.status.toLowerCase();
                    const reason = formatInjuryReason(injury.reason) ?? t("dashboard_injury_reason");
                    return (
                      <li key={`${injury.player}-${injury.team}-${index}`} className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-2/60 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-text-primary">{injury.player}</p>
                          <p className="mt-0.5 text-xs text-text-muted">{injury.team}{injury.matchup ? ` · ${injury.matchup}` : ""}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <Badge tone={status === "out" ? "error" : "warn"}>{translatedValue(injury.status, injuryStatusTranslation, t)}</Badge>
                          <p className="mt-1 max-w-32 truncate text-[10px] text-text-muted" title={reason}>{reason}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : <Empty text="dashboard_empty_injuries" t={t} icon="injuries" />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "roster-moves",
      colSpan: 1,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_moves")} icon="trades" href="/teams" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.roster_moves.status} retry={retry} t={t}>
            <div className="mb-3 flex items-center gap-2 text-xs text-text-secondary">
              <Badge tone="warn">{t("dashboard_derived_label")}</Badge>
            </div>
            {summary?.roster_moves.data.events?.length ? (
              <ul className="space-y-2">
                {summary.roster_moves.data.events.slice(0, 6).map((move) => (
                  <li key={`${move.player_id}-${move.detected_on}`} className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-2/60 px-3 py-2.5">
                    <span className="truncate text-sm font-semibold text-text-primary">{move.player}</span>
                    <span className="shrink-0 text-xs text-text-secondary">{move.from_team || "—"} <span aria-hidden="true">→</span> {move.to_team || "—"}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty text="dashboard_empty_moves" t={t} />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "news",
      colSpan: 2,
      rowSpan: 2,
      content: (
        <CardFrame title={t("dashboard_section_news")} icon="news" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.news.status} retry={retry} t={t}>
            {summary?.news.data.items?.length && now != null ? (
              <div className="divide-y divide-border-subtle">
                {summary.news.data.items.slice(0, 5).map((item, index) => <NewsItem key={`${item.url ?? item.title}-${index}`} item={item} now={now} language={language} t={t} />)}
              </div>
            ) : <Empty text="dashboard_empty_news" t={t} icon="news" />}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "telegram",
      colSpan: 4,
      rowSpan: 1,
      content: (
        <CardFrame title={t("dashboard_section_telegram")} icon="telegram" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.telegram.status} retry={retry} t={t}>
            {summary ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={summary.telegram.data.configured ? "ok" : "unavailable"}>{summary.telegram.data.configured ? t("dashboard_status_configured") : t("dashboard_status_not_configured")}</Badge>
                  <Badge tone={summary.telegram.data.reachable ? "ok" : summary.telegram.data.configured ? "error" : "unavailable"}>{summary.telegram.data.reachable ? t("dashboard_status_reachable") : t("dashboard_status_unreachable")}</Badge>
                </div>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border-subtle bg-surface-2/60 p-3">
                    <dt className="text-[11px] text-text-muted">{t("dashboard_last_sent")}</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-text-primary">{formatDate(summary.telegram.data.last_sent_at, language)}</dd>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface-2/60 p-3">
                    <dt className="text-[11px] text-text-muted">{t("dashboard_last_attempt")}</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-text-primary">{formatDate(summary.telegram.data.last_attempt_at, language)}</dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </SectionBody>
        </CardFrame>
      ),
    },
    {
      id: "schedules",
      colSpan: 4,
      rowSpan: 3,
      content: (
        <CardFrame title={t("dashboard_section_schedules")} icon="schedule" href="/betting" label={t("dashboard_view_details")}>
          <SectionBody loading={loading} failed={requestFailed} status={summary?.schedules.status} retry={retry} t={t}>
            {scheduledTimers.length ? (
              <div className="space-y-2">
                {scheduledTimers.map((timer) => {
                  const tone: StatusTone = timer.status !== "ok" ? "unavailable" : timer.last_result === "success" ? "ok" : timer.last_result ? "error" : "unavailable";
                  const resultText = timer.last_result === "success"
                    ? t("dashboard_timer_success")
                    : timer.last_result
                      ? t("dashboard_timer_failed")
                      : t("dashboard_timer_unknown");
                  return (
                    <article key={timer.name} className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-2/60 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-text-primary">{timer.name}</h3>
                        <p className="mt-1 text-[11px] text-text-muted">{t("dashboard_last_run")}: {formatDate(timer.last_run, language)}</p>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                        <div className="text-right">
                          <p className="mb-1 text-[10px] uppercase tracking-wide text-text-muted">{t("dashboard_next_run")}</p>
                          <ScheduleCountdown nextRun={timer.next_run} now={now} locale={locale} unavailable={t("dashboard_countdown_unavailable")} t={t} />
                        </div>
                        <Badge tone={tone}>{resultText}</Badge>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : <Empty text="dashboard_empty_timers" t={t} />}
          </SectionBody>
        </CardFrame>
      ),
    },
  ];

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-transparent px-4 pb-12 pt-8 text-text-primary sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1600px] space-y-8">
          <header className="flex flex-col gap-5 border-b border-border-subtle pb-6 xl:flex-row xl:items-end xl:justify-between xl:gap-8">
            <div className="min-w-0">
              <SplitText
                text={t("dashboard_welcome")}
                tag="h1"
                textAlign="left"
                trigger="load"
                splitType="words"
                effect="rise"
                delay={70}
                duration={0.8}
                className="text-sm font-semibold tracking-wide text-accent"
              />
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">{t("dashboard_heading")}</h2>
              <p className="bento-autohide mt-2 max-w-2xl text-sm leading-6 text-text-secondary">{t("dashboard_subtitle")}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-3 xl:w-[23rem] xl:shrink-0 xl:items-end">
              <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-muted">
                <span className="font-semibold text-text-secondary">{t("dashboard_generated")}</span>
                <span className="tabular-nums">{formatDate(generatedAt, language, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-xs" aria-label={t("dashboard_health")}>
                <span className="font-semibold text-text-secondary">{t("dashboard_health")}:</span>
                <Badge tone={tickUnknown ? "unavailable" : tickHealthy ? "ok" : "error"}>
                  <Icon name={tickUnknown ? "statusWarn" : tickHealthy ? "statusOk" : "statusWarn"} size={13} />
                  {tickUnknown ? t("dashboard_tick_unknown") : tickHealthy ? t("dashboard_tick_ok") : t("dashboard_tick_failing")}
                </Badge>
                <span className="text-text-muted">·</span>
                <span className="tabular-nums text-text-secondary">
                  {credits == null ? t("dashboard_not_available") : `${credits} ${t("dashboard_credits_left")}`}
                </span>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
            {kpiItems.map((item) => (
              <div key={String(item.id)} className="min-h-0 min-w-0">
                {item.content}
              </div>
            ))}
          </div>

          <MagicBento
            columns={4}
            rowHeight={200}
            gap={12}
            radius={20}
            glowColor="#f4f4f5"
            spotlightRadius={160}
            particleCount={24}
            enableBorderGlow
            enableSpotlight={false}
            enableStars={false}
            enableTilt={false}
            enableMagnetism={false}
            clickEffect={false}
            textAutoHide
            intro
            style={bentoStyle}
            items={cardItems}
          />
        </div>
      </main>
    </>
  );
}
