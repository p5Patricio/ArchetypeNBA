"use client";

import React from "react";
import { type StrategySummary } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface StrategyKpisProps {
  strategies: StrategySummary[];
  loading?: boolean;
}

export function StrategyKpis({ strategies, loading }: StrategyKpisProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  const getStrategyMeta = (key: string) => {
    switch (key.toLowerCase()) {
      case "flat":
        return {
          title: isEs ? "Flat (1 Unidad)" : "Flat (1 Unit)",
          desc: isEs
            ? "Apuesta plana de 1 unidad fija. Instrumento de referencia sin sesgo de tamaño para validar si el modelo tiene ventaja matemática pura."
            : "Flat 1-unit stake. Unbiased baseline instrument to validate whether the predictive model has raw edge without sizing bias.",
          badge: isEs ? "Referencia" : "Baseline",
          badgeColor: "bg-surface-2 text-text-primary border-border-subtle",
        };
      case "kelly_fractional":
        return {
          title: isEs ? "Kelly 1/4 (Fraccional)" : "Quarter-Kelly (Fractional)",
          desc: isEs
            ? "Criterio Kelly a un cuarto (topes: 2% pick, 4% partido, 10% día). Optimiza el crecimiento de capital asumiendo probabilidades exactas."
            : "Fixed quarter-Kelly sizing (caps: 2% bet, 4% game, 10% day). Maximizes wealth growth assuming calibrated probabilities.",
          badge: isEs ? "Crecimiento" : "Growth",
          badgeColor: "bg-info/10 text-info border-info/30",
        };
      case "kelly_shrunk":
        return {
          title: isEs ? "Kelly Contraído (Shrunk)" : "Shrunk Kelly (Uncertainty)",
          desc: isEs
            ? "Kelly con contracción por incertidumbre del modelo (Baker & McHale). Reduce la exposición ante muestras reducidas o fuerte desacuerdo con Pinnacle."
            : "Kelly shrunk for model parameter uncertainty (Baker & McHale). Reduces exposure with smaller samples or large market disagreement.",
          badge: isEs ? "Robusto" : "Robust",
          badgeColor: "bg-warning/10 text-warning border-warning/30",
        };
      case "market_edge":
        return {
          title: isEs ? "Benchmark de Mercado" : "Market-Only Benchmark",
          desc: isEs
            ? "Benchmark puro sin modelo predictivo. Apuesta sólo cuando la mejor cuota comercial supera la probabilidad de cierre fair de Pinnacle."
            : "Pure market benchmark with no model. Bets strictly when the best book quote beats Pinnacle's de-vigged fair close.",
          badge: isEs ? "Sin Modelo" : "No Model",
          badgeColor: "bg-accent/10 text-accent border-accent/30",
        };
      case "calibrated":
        return {
          title: isEs ? "Calibrada (mezcla logit)" : "Calibrated (logit blend)",
          desc: isEs
            ? "Flat de 1 u. Mezcla logit del modelo con Pinnacle usando un peso ajustado con evidencia propia; sólo apuesta si el modelo está a menos de 6 pp de Pinnacle y el peso es mayor que 0."
            : "Flat 1 u. Logit blend of the model with Pinnacle using a weight fitted on its own record; bets only when the model is within 6 pp of Pinnacle and the weight is above 0.",
          badge: isEs ? "Calibrada" : "Calibrated",
          badgeColor: "bg-success/10 text-success border-success/30",
        };
      default:
        return {
          title: key.replace(/_/g, " ").toUpperCase(),
          desc: isEs
            ? "Estrategia cuantitativa de asignación y gestión de bankroll."
            : "Quantitative staking and bankroll management strategy.",
          badge: isEs ? "Estrategia" : "Strategy",
          badgeColor: "bg-success/10 text-success border-success/30",
        };
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft animate-pulse space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-28 bg-surface-3 rounded-[var(--radius-md)]" />
              <div className="h-5 w-16 bg-surface-2 rounded-full" />
            </div>
            <div className="h-8 w-32 bg-surface-3 rounded-[var(--radius-md)]" />
            <div className="space-y-2 pt-2">
              <div className="h-4 w-full bg-surface-2 rounded-[var(--radius-sm)]" />
              <div className="h-4 w-3/4 bg-surface-2 rounded-[var(--radius-sm)]" />
            </div>
            <div className="pt-3 border-t border-border-subtle grid grid-cols-2 gap-2">
              <div className="h-4 bg-surface-2 rounded-[var(--radius-sm)]" />
              <div className="h-4 bg-surface-2 rounded-[var(--radius-sm)]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!strategies || strategies.length === 0) {
    return (
      <div className="rounded-[var(--radius-xl)] border border-dashed border-border-subtle bg-surface-1 p-8 text-center">
        <Icon name="cash" className="mx-auto h-8 w-8 text-text-muted mb-2" />
        <p className="text-body font-semibold text-text-primary">
          {isEs ? "No hay estrategias registradas todavía" : "No registered strategies yet"}
        </p>
        <p className="text-caption text-text-secondary mt-1">
          {isEs
            ? "Las apuestas simuladas se registrarán automáticamente en el próximo tick."
            : "Simulated paper bets will populate on the next pipeline tick."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {strategies.map((s) => {
        const meta = getStrategyMeta(s.strategy);
        const pnl = s.pnl_units ?? 0;
        const roi = s.roi != null ? s.roi : null;
        const winRate = s.win_rate != null ? s.win_rate * 100 : null;
        const isProfit = pnl > 0.0001;
        const isLoss = pnl < -0.0001;

        return (
          <div
            key={s.strategy}
            className="flex flex-col justify-between rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft hover:border-border-subtle hover:shadow-soft transition-all duration-200"
          >
            <div>
              {/* Header: Name + Badge */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-bold text-body text-text-primary tracking-tight flex items-center gap-1.5">
                  <Icon name="cash" className="h-4 w-4 text-accent shrink-0" />
                  <span>{meta.title}</span>
                </h3>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold border ${meta.badgeColor}`}
                >
                  {meta.badge}
                </span>
              </div>

              {/* Main Bankroll */}
              <div className="mb-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-0.5">
                  {isEs ? "Bankroll Actual" : "Current Bankroll"}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-title sm:text-title font-black text-text-primary tabular-nums">
                    {s.bankroll.toFixed(2)}
                  </span>
                  <span className="text-caption font-bold text-text-secondary">
                    u <span className="font-normal text-[11px] text-text-muted">({isEs ? "inicial 100.00" : "init 100.00"})</span>
                  </span>
                </div>
              </div>

              {/* P/L & ROI Row */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle mb-4">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1 flex items-center gap-1">
                    <span>P/L</span>
                  </div>
                  <div
                    className={`flex items-center gap-1 text-body font-black tabular-nums ${
                      isProfit
                        ? "text-success"
                        : isLoss
                        ? "text-danger"
                        : "text-text-secondary"
                    }`}
                  >
                    {isProfit ? (
                      <Icon name="trendUp" className="h-4 w-4 shrink-0 text-success" />
                    ) : isLoss ? (
                      <Icon name="trendDown" className="h-4 w-4 shrink-0 text-danger" />
                    ) : (
                      <Icon name="neutral" className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                    )}
                    <span>
                      {pnl > 0 ? `+${pnl.toFixed(2)}` : pnl.toFixed(2)} u
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1">
                    <span>ROI</span>
                  </div>
                  <div
                    className={`text-body font-black tabular-nums ${
                      roi != null && roi > 0
                        ? "text-success"
                        : roi != null && roi < 0
                        ? "text-danger"
                        : "text-text-secondary"
                    }`}
                  >
                    {roi != null
                      ? `${roi > 0 ? "+" : ""}${(roi * 100).toFixed(1)}%`
                      : "—"}
                  </div>
                </div>
              </div>

              {/* Bets & Win Rate stats */}
              <div className="space-y-1.5 text-caption text-text-secondary border-t border-border-subtle pt-3 mb-4">
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary flex items-center gap-1">
                    <Icon name="statusOk" className="h-3.5 w-3.5 text-text-muted" />
                    {isEs ? "Cerradas / Pendientes:" : "Settled / Pending:"}
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {s.settled}{" "}
                    <span className="font-normal text-text-muted">/</span>{" "}
                    {s.pending}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary flex items-center gap-1">
                    <Icon name="percent" className="h-3.5 w-3.5 text-text-muted" />
                    {isEs ? "Tasa de Acierto (Win):" : "Win Rate:"}
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {winRate != null ? `${winRate.toFixed(1)}%` : "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Plain language caption */}
            <div className="text-[11px] leading-relaxed text-text-secondary bg-surface-2 p-2.5 rounded-[var(--radius-lg)] border border-border-subtle mt-2">
              <span className="font-semibold text-text-primary block mb-0.5">
                {isEs ? "Qué representa:" : "What this is:"}
              </span>
              {meta.desc}
            </div>
          </div>
        );
      })}
    </div>
  );
}
