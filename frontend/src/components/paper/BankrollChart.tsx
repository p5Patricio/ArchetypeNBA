"use client";

import React, { useMemo } from "react";
import { LineAreaChart, type ChartDatum } from "@/components/charts/Charts";
import { type PaperBankrollResponse } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface BankrollChartProps {
  data?: PaperBankrollResponse | null;
  loading?: boolean;
}

interface StrategyStyle {
  color: string;
  labelEs: string;
  labelEn: string;
  patternEs: string;
  patternEn: string;
}

const STRATEGY_STYLES: Record<string, StrategyStyle> = {
  flat: {
    color: "var(--success)",
    labelEs: "Flat (1 u)",
    labelEn: "Flat (1 u)",
    patternEs: "Círculo, línea continua",
    patternEn: "Circle, solid line",
  },
  kelly_fractional: {
    color: "var(--text-muted)",
    labelEs: "Kelly 1/4 (Fraccional)",
    labelEn: "Quarter-Kelly (Fractional)",
    patternEs: "Cuadrado, línea a trazos",
    patternEn: "Square, dashed line",
  },
  kelly_shrunk: {
    color: "var(--warning)",
    labelEs: "Kelly Shrunk (Incertidumbre)",
    labelEn: "Shrunk Kelly (Uncertainty)",
    patternEs: "Triángulo, línea punteada",
    patternEn: "Triangle, dotted line",
  },
  market_edge: {
    color: "var(--chart-4)",
    labelEs: "Market Benchmark (Sin Modelo)",
    labelEn: "Market Benchmark (No Model)",
    patternEs: "Rombo, raya y punto",
    patternEn: "Diamond, dash-dot line",
  },
  calibrated: {
    color: "var(--chart-3)",
    labelEs: "Calibrada (mezcla logit)",
    labelEn: "Calibrated (logit blend)",
    patternEs: "Aspa, línea de trazos cortos",
    patternEn: "Cross, short-dash line",
  },
};

const DEFAULT_STYLE: StrategyStyle = {
  color: "var(--text-muted)",
  labelEs: "Estrategia",
  labelEn: "Strategy",
  patternEs: "Estrella, trazos",
  patternEn: "Star, dashes",
};

export function BankrollChart({ data, loading }: BankrollChartProps) {
  const { language, t } = usePreferences();
  const isEs = language === "es";

  const { series, summaries, hasData } = useMemo(() => {
    if (!data || !data.series || Object.keys(data.series).length === 0) {
      return { series: [], summaries: [], hasData: false };
    }

    const strategies = Object.keys(data.series);
    let totalPoints = 0;
    strategies.forEach((st) => {
      totalPoints += data.series[st]?.length || 0;
    });
    if (totalPoints === 0) {
      return { series: [], summaries: [], hasData: false };
    }

    interface TimelineEvent {
      time: number;
      strategy: string;
      bankroll: number;
    }

    const events: TimelineEvent[] = [];
    strategies.forEach((strategy) => {
      (data.series[strategy] || []).forEach((pt) => {
        events.push({
          time: new Date(pt.settled_at).getTime(),
          strategy,
          bankroll: pt.bankroll,
        });
      });
    });
    events.sort((a, b) => a.time - b.time);

    const currentBankrolls: Record<string, number> = {};
    strategies.forEach((st) => {
      currentBankrolls[st] = 100.0;
    });

    const builtSeries = strategies.map((strategy) => {
      const style = STRATEGY_STYLES[strategy] ?? {
        ...DEFAULT_STYLE,
        labelEs: strategy.replace(/_/g, " "),
        labelEn: strategy.replace(/_/g, " "),
      };
      const points: ChartDatum[] = [
        { label: t("start_label", { units: "100 u" }), value: 100.0 },
      ];
      events.forEach((ev, index) => {
        currentBankrolls[ev.strategy] = ev.bankroll;
        const date = new Date(ev.time);
        const stamp = date.toLocaleString(isEs ? "es-MX" : "en-US", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
        points.push({ label: `${stamp} #${index + 1}`, value: Number(currentBankrolls[strategy].toFixed(2)) });
      });
      return {
        strategy,
        name: isEs ? style.labelEs : style.labelEn,
        pattern: isEs ? style.patternEs : style.patternEn,
        color: style.color,
        points,
      };
    });

    const builtSummaries = strategies.map((strategy) => {
      const values = builtSeries.find((s) => s.strategy === strategy)?.points.map((p) => p.value) ?? [100.0];
      const current = values[values.length - 1];
      const style = STRATEGY_STYLES[strategy] ?? DEFAULT_STYLE;
      const pnl = current - 100.0;
      return {
        strategy,
        name: isEs ? style.labelEs : style.labelEn,
        pattern: isEs ? style.patternEs : style.patternEn,
        color: style.color,
        current,
        peak: Math.max(...values),
        trough: Math.min(...values),
        pnl,
        roi: (pnl / 100.0) * 100,
        pointsCount: (data.series[strategy] || []).length,
      };
    });

    return { series: builtSeries, summaries: builtSummaries, hasData: true };
  }, [data, isEs, t]);

  if (loading) {
    return (
      <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft animate-pulse space-y-4">
        <div className="h-6 w-56 bg-surface-3 rounded-[var(--radius-md)]" />
        <div className="h-72 w-full bg-surface-2 rounded-[var(--radius-card)]" />
        <div className="h-16 w-full bg-surface-2 rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft">
      <div className="mb-6">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-0.5 text-caption font-black text-accent">
          <Icon name="series" className="h-3 w-3 text-accent" />
          <span>{t("bankroll_trajectory_label")}</span>
        </div>
        <h2 className="text-heading sm:text-title font-black text-text-primary tracking-tight">
          {t("bankroll_title")}
        </h2>
        <p className="mt-0.5 text-caption sm:text-body text-text-secondary">{t("bankroll_description")}</p>
      </div>

      {!hasData || series.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border-subtle bg-surface-2 p-6 text-center">
          <Icon name="empty" className="mb-2 h-8 w-8 text-text-muted" />
          <p className="text-body font-semibold text-text-primary">{t("bankroll_empty_title")}</p>
          <p className="mt-1 max-w-sm text-caption text-text-secondary">{t("bankroll_empty_description")}</p>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {series.map((item) => (
              <section
                key={item.strategy}
                className="min-w-0 rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <h3 className="text-body font-bold text-text-primary">{item.name}</h3>
                  <span className="text-caption text-text-secondary">{item.pattern}</span>
                </div>
                <LineAreaChart
                  data={item.points}
                  height={200}
                  ariaLabel={t("bankroll_chart_aria", { strategy: item.name })}
                  tableLabel={t("bankroll_chart_table", { strategy: item.name })}
                  formatValue={(value) => `${value.toFixed(0)} u`}
                />
              </section>
            ))}
          </div>

          <div className="mt-8 border-t border-border-subtle pt-6">
            <h3 className="mb-3 text-caption font-bold uppercase tracking-wider text-text-secondary">
              {t("bankroll_summary_title")}
            </h3>
            <div className="overflow-x-auto">
              <table
                className="w-full text-left text-caption text-text-primary"
                aria-label={t("bankroll_summary_title")}
              >
                <thead className="border-b border-border-subtle bg-surface-2 text-[11px] font-black uppercase tracking-wider text-text-secondary">
                  <tr>
                    <th scope="col" className="rounded-l-[var(--radius-md)] px-3 py-2">
                      {t("bankroll_series_label")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">{t("bets_label")}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t("peak_label")}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t("trough_label")}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t("current_label")}</th>
                    <th scope="col" className="rounded-r-[var(--radius-md)] px-3 py-2 text-right">{t("net_pl_label")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {summaries.map((s) => {
                    const isUp = s.pnl > 0.0001;
                    const isDown = s.pnl < -0.0001;
                    return (
                      <tr key={s.strategy} className="transition hover:bg-surface-2">
                        <td className="flex items-center gap-2 px-3 py-2.5 font-bold text-text-primary">
                          <span
                            className="inline-block h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: s.color }}
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block">{s.name}</span>
                            <span className="block text-[10px] font-normal text-text-secondary">{s.pattern}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.pointsCount}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">{s.peak.toFixed(2)} u</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">{s.trough.toFixed(2)} u</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-text-primary">{s.current.toFixed(2)} u</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-black">
                          <span
                            className={`inline-flex items-center gap-0.5 ${
                              isUp ? "text-success" : isDown ? "text-danger" : "text-text-secondary"
                            }`}
                          >
                            {isUp && <Icon name="trendUp" className="h-3.5 w-3.5" />}
                            {isDown && <Icon name="trendDown" className="h-3.5 w-3.5" />}
                            <span>
                              {s.pnl > 0 ? `+${s.pnl.toFixed(2)}` : s.pnl.toFixed(2)} u ({s.roi > 0 ? "+" : ""}
                              {s.roi.toFixed(1)}%)
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
