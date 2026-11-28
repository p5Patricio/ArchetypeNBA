"use client";

import React from "react";
import { type ChallengerResponse } from "@/lib/api";
import { GainVisualizer } from "./GainVisualizer";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface ChallengerCardProps {
  challenger: ChallengerResponse;
}

export function ChallengerCard({ challenger }: ChallengerCardProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  const targetN = challenger.target_n || 150;
  const pairedN = challenger.paired_n || 0;
  const progressPct = Math.min(100, Math.round((pairedN / targetN) * 100));

  const getDecisionBadge = (decision: string) => {
    switch (decision.toLowerCase()) {
      case "promoted":
        return {
          label: isEs ? "Promovido a Campeón" : "Promoted to Champion",
          styles: "bg-success/10 text-success border-success/30",
          icon: "statusOk" as const,
        };
      case "retired":
        return {
          label: isEs ? "Retirado / Descartado" : "Retired / Discarded",
          styles: "bg-danger/10 text-danger border-danger/30",
          icon: "statusNegative" as const,
        };
      case "keep_shadow":
        return {
          label: isEs ? "Mantener en Shadow" : "Keep in Shadow",
          styles: "bg-info/10 text-info border-info/30",
          icon: "scout" as const,
        };
      case "insufficient_data":
      default:
        return {
          label: isEs ? "Datos Insuficientes" : "Insufficient Data",
          styles: "bg-surface-2 text-text-primary border-border-subtle",
          icon: "clock" as const,
        };
    }
  };

  const decisionBadge = getDecisionBadge(challenger.decision || challenger.last_decision || "insufficient_data");
  
  const marginNllMean = challenger.margin_nll_gain?.mean ?? null;
  const marketBrierGap = challenger.market_brier_gap ?? null;

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft hover:border-border-subtle transition-all duration-200 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-text-muted">
              {isEs ? "RETADOR EN SOMBRA" : "SHADOW CHALLENGER"}
            </span>
            <span className="font-mono text-caption font-bold text-text-secondary bg-surface-2 px-2 py-0.5 rounded-[var(--radius-md)] border border-border-subtle">
              ID #{challenger.model_id}
            </span>
          </div>
          <h3 className="text-heading sm:text-title font-black text-text-primary tracking-tight flex items-center gap-2">
            <Icon name="compare" className="h-5 w-5 text-accent" />
            <span>{challenger.label}</span>
          </h3>
        </div>

        {/* Audit Decision Badge */}
        <div className="shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-card)] border text-caption font-black shadow-soft ${decisionBadge.styles}`}
          >
            <Icon name={decisionBadge.icon} className="h-4 w-4 shrink-0" />
            <span>{decisionBadge.label}</span>
          </div>
        </div>
      </div>

      {/* Progress Bar: Paired Games vs Target */}
      <div className="rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-5 space-y-2">
        <div className="flex items-center justify-between text-caption">
          <span className="font-bold text-text-primary flex items-center gap-1.5">
            <Icon name="goal" className="h-4 w-4 text-accent" />
            <span>{isEs ? "Muestra Evaluada en Pares:" : "Paired Games Evaluated:"}</span>
          </span>
          <span className="font-mono font-black text-text-primary">
            {pairedN} <span className="font-normal text-text-muted">/</span> {targetN}{" "}
            <span className="text-accent font-extrabold">({progressPct}%)</span>
          </span>
        </div>

        {/* Progress Bar Track */}
        <div className="w-full bg-surface-3 rounded-full h-3 overflow-hidden p-0.5">
          <div
            className="bg-gradient-to-r from-accent to-warning h-2 rounded-full transition-all duration-500"
            style={{ width: `${progressPct}%` }}
            role="progressbar"
            aria-valuenow={pairedN}
            aria-valuemin={0}
            aria-valuemax={targetN}
          />
        </div>

        <div className="flex justify-between text-[11px] text-text-secondary pt-1">
          <span>
            {isEs
              ? `${Math.max(0, targetN - pairedN)} partidos faltantes para el umbral mínimo de 150`
              : `${Math.max(0, targetN - pairedN)} games remaining for the 150 paired threshold`}
          </span>
          <span className="font-mono">
            {challenger.days_live != null
              ? `${Math.round(challenger.days_live)} ${isEs ? "días activo" : "days live"}`
              : ""}
          </span>
        </div>
      </div>

      {/* Primary Signal: Log-Loss Gain Visualizer */}
      <div className="rounded-[var(--radius-card)] border border-border-subtle p-5 bg-surface-1 space-y-2">
        <GainVisualizer
          gain={challenger.log_loss_gain}
          metricName={
            isEs
              ? "Ganancia de Log-Loss vs Campeón (Métrica Primaria)"
              : "Log-Loss Gain vs Champion (Primary Metric)"
          }
        />
      </div>

      {/* Secondary Metrics Grid: Margin-NLL & Brier Gap vs Market */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Margin NLL Gain */}
        <div className="rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1">
            {isEs ? "Ganancia de NLL de Margen" : "Margin NLL Gain"}
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-heading sm:text-heading font-black font-mono tabular-nums ${
                marginNllMean != null && marginNllMean > 0
                  ? "text-success"
                  : marginNllMean != null && marginNllMean < 0
                  ? "text-danger"
                  : "text-text-primary"
              }`}
            >
              {marginNllMean != null
                ? `${marginNllMean > 0 ? "+" : ""}${marginNllMean.toFixed(4)}`
                : "—"}
            </span>
            {challenger.margin_nll_gain?.ci_low != null && (
              <span className="text-[11px] text-text-muted font-mono">
                [{challenger.margin_nll_gain.ci_low.toFixed(3)},{" "}
                {challenger.margin_nll_gain.ci_high?.toFixed(3) ?? "—"}]
              </span>
            )}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            {isEs
              ? "Calidad de predicción del margen de puntos. No debe empeorar significativamente."
              : "Point margin spread accuracy. Must not be significantly worse."}
          </p>
        </div>

        {/* Brier Gap vs Market */}
        <div className="rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1">
            {isEs ? "Brecha Brier vs Mercado Sharp" : "Brier Gap vs Sharp Market"}
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-heading sm:text-heading font-black font-mono tabular-nums ${
                marketBrierGap != null && marketBrierGap <= 0.005
                  ? "text-text-primary"
                  : "text-warning"
              }`}
            >
              {marketBrierGap != null
                ? `${marketBrierGap > 0 ? "+" : ""}${marketBrierGap.toFixed(4)}`
                : "—"}
            </span>
            <span className="text-[11px] text-text-muted">
              {isEs ? "(tolerancia ≤ 0.005)" : "(max tolerance ≤ 0.005)"}
            </span>
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            {isEs
              ? "Distancia frente a la calibración del cierre sharp de Pinnacle."
              : "Distance compared to Pinnacle's de-vigged closing calibration."}
          </p>
        </div>
      </div>

      {/* Promotion Gate Status in Plain Words */}
      <div className="rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-4 text-caption space-y-1.5">
        <div className="flex items-center gap-2 font-bold text-text-primary">
          <Icon name="lock" className="h-4 w-4 text-accent shrink-0" />
          <span>{isEs ? "Estado de las Compuertas de Promoción:" : "Promotion Gate Evaluation:"}</span>
        </div>
        <p className="text-text-secondary leading-relaxed font-mono text-[11px] bg-surface-1 p-3 rounded-[var(--radius-lg)] border border-border-subtle">
          {challenger.gate_text ||
            (isEs
              ? "Muestra insuficiente para abrir auditoría de compuertas (mínimo 150 partidos en pares y 14 días)."
              : "Insufficient sample to trigger audit gates (minimum 150 paired games and 14 days).")}
        </p>
        {challenger.last_reason && (
          <div className="text-[11px] text-text-secondary pt-1">
            <span className="font-semibold text-text-primary">{isEs ? "Última razón:" : "Last audit log:"}</span>{" "}
            {challenger.last_reason}
          </div>
        )}
      </div>
    </div>
  );
}
