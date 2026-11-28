"use client";

import React from "react";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";
import { PageHeader } from "@/components/PageHeader";
import { DataFreshnessChip } from "./DataFreshnessChip";

interface PropsHeaderProps {
  stale?: boolean;
  age?: string | null;
  date?: string;
  onRefresh: () => void;
  isRefreshing: boolean;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  hasProps: boolean;
  sendTelegram: boolean;
  onToggleSendTelegram: (val: boolean) => void;
  className?: string;
}

export function PropsHeader({
  stale,
  age,
  date,
  onRefresh,
  isRefreshing,
  onRunAnalysis,
  isAnalyzing,
  hasProps,
  sendTelegram,
  onToggleSendTelegram,
  className = "",
}: PropsHeaderProps) {
  const { language, t } = usePreferences();
  const isEs = language === "es";

  return (
    <section
      aria-label={t("page_props_title")}
      className={`relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-10 lg:py-14 shadow-soft ${className}`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Pill, Title, Subtitle, Disclaimer */}
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              {/* Quant Pill Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3.5 py-1 text-caption font-black text-accent shadow-soft">
                <Icon name="props" className="h-3.5 w-3.5 text-accent" />
                <span>
                  {isEs
                    ? "MODELO EXPERIMENTAL • MONTE CARLO (SIN VALIDAR)"
                    : "EXPERIMENTAL MODEL • MONTE CARLO (UNVALIDATED)"}
                </span>
              </div>

              {/* Data Freshness Chip */}
              <DataFreshnessChip
                stale={stale}
                age={age}
                date={date}
                onRefresh={onRefresh}
                isRefreshing={isRefreshing}
                disabled={isAnalyzing}
              />
            </div>

            <PageHeader icon="props" title={t("page_props_title")} description={t("page_props_subtitle")} />

            {/* Visible Paper Analysis Disclaimer */}
            <div className="inline-flex items-center gap-2 rounded-[var(--radius-lg)] bg-surface-2 px-3 py-1.5 text-[11px] font-semibold text-text-secondary border border-border-subtle">
              <Icon name="info" className="h-3.5 w-3.5 text-text-muted shrink-0" />
              <span>
                {isEs
                  ? "Análisis para simulación (paper trading) únicamente — no constituye asesoramiento financiero ni de apuestas."
                  : "Paper analysis only — not financial or real-money betting advice."}
              </span>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex flex-wrap items-center gap-3 shrink-0 self-start lg:self-center">
            {/* Telegram Dispatch Toggle */}
            <label className="flex items-center gap-2 cursor-pointer select-none px-3.5 py-2.5 rounded-[var(--radius-card)] bg-surface-1 border border-border-subtle text-caption font-semibold text-text-primary hover:border-border-subtle hover:bg-surface-2 shadow-soft transition-all focus-within:ring-2 focus-within:ring-info/50">
              <input
                type="checkbox"
                checked={sendTelegram}
                onChange={(e) => onToggleSendTelegram(e.target.checked)}
                className="rounded-[var(--radius-xs)] border-border-subtle text-info focus:ring-info/50 h-4 w-4 cursor-pointer"
              />
              <Icon name="telegram" className="h-3.5 w-3.5 text-info" />
              <span>{isEs ? "Despachar a Telegram" : "Send to Telegram"}</span>
            </label>

            {/* Primary Action Button: Run AI Analysis */}
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={isAnalyzing || isRefreshing}
              className="rounded-[var(--radius-card)] bg-gradient-to-r from-accent via-accent to-warning px-5 py-2.5 text-caption font-black text-text-inverse shadow-soft hover:from-accent hover:to-warning hover: active:scale-[0.98] transition-all inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              {isAnalyzing ? (
                <Icon name="refresh" className="h-4 w-4 animate-spin text-text-inverse" />
              ) : (
                <Icon name="energy" className="h-4 w-4 text-warning fill-warning/30" />
              )}
              <span>
                {isAnalyzing
                  ? isEs
                    ? "Simulando (10,000 corridas)..."
                    : "Simulating (10k runs)..."
                  : hasProps
                  ? isEs
                    ? "Re-ejecutar Análisis IA"
                    : "Re-run AI Analysis"
                  : isEs
                  ? "Ejecutar Análisis IA"
                  : "Run AI Analysis"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
