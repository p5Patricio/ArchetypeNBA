"use client";

import React from "react";
import { type ChampionResponse } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface ChampionCardProps {
  champion?: ChampionResponse | null;
  loading?: boolean;
}

export function ChampionCard({ champion, loading }: ChampionCardProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  if (loading) {
    return (
      <div
        className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft animate-pulse space-y-4"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 bg-warning/10 rounded-[var(--radius-card)]" />
          <div className="space-y-2">
            <div className="h-6 w-48 bg-surface-3 rounded-[var(--radius-md)]" />
            <div className="h-4 w-32 bg-surface-2 rounded-[var(--radius-sm)]" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
          <div className="h-20 bg-surface-2 rounded-[var(--radius-card)]" />
          <div className="h-20 bg-surface-2 rounded-[var(--radius-card)]" />
          <div className="h-20 bg-surface-2 rounded-[var(--radius-card)]" />
          <div className="h-20 bg-surface-2 rounded-[var(--radius-card)]" />
        </div>
      </div>
    );
  }

  if (!champion) {
    return (
      <div className="rounded-[var(--radius-xl)] border border-dashed border-border-subtle bg-surface-1 p-8 text-center">
        <Icon name="champion" className="mx-auto h-8 w-8 text-text-muted mb-2" />
        <p className="text-body font-semibold text-text-primary">
          {isEs ? "No hay un modelo campeón registrado" : "No active champion model found"}
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-xl)] border border-warning/30 bg-gradient-to-br from-warning/10 via-surface-2 to-accent/10 p-6 sm:p-8 shadow-soft">
      {/* Top Background Glow */}
      <div className="absolute top-0 right-0 -mt-10 -mr-10 h-48 w-48 rounded-full bg-warning blur-3xl pointer-events-none" />

      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-warning/30 pb-6 mb-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-card)] bg-gradient-to-br from-warning to-accent text-text-primary shadow-soft shadow-amber-500/20 shrink-0">
            <Icon name="champion" className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-warning">
                {isEs ? "MODELO CAMPEÓN ACTIVO" : "ACTIVE CHAMPION MODEL"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-success/10 text-success px-2 py-0.5 text-[10px] font-black border border-success/30">
                <Icon name="statusOk" className="h-3 w-3 text-success" />
                <span>{isEs ? "En Producción" : "In Production"}</span>
              </span>
            </div>
            <h2 className="text-title sm:text-title font-black text-text-primary tracking-tight mt-0.5">
              {champion.label}
            </h2>
          </div>
        </div>

        {/* Model ID Tag */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-caption bg-surface-1 border border-warning/30 text-warning px-3 py-1.5 rounded-[var(--radius-lg)] font-bold shadow-soft">
            Model ID #{champion.model_id}
          </span>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <div className="rounded-[var(--radius-card)] bg-surface-1 border border-border-subtle p-4 shadow-soft">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            {isEs ? "Rol en el Sistema" : "System Role"}
          </div>
          <div className="text-body sm:text-heading font-black text-text-primary capitalize">
            {champion.role}
          </div>
          <div className="text-[11px] text-text-secondary mt-0.5">
            {isEs ? "Genera apuestas de papel" : "Executes paper bets"}
          </div>
        </div>

        <div className="rounded-[var(--radius-card)] bg-surface-1 border border-border-subtle p-4 shadow-soft">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            {isEs ? "Pronósticos Emitidos" : "Predictions Made"}
          </div>
          <div className="text-body sm:text-heading font-black text-text-primary tabular-nums">
            {champion.predictions}
          </div>
          <div className="text-[11px] text-text-secondary mt-0.5">
            {isEs ? "H2H y Hándicaps" : "H2H & Spreads"}
          </div>
        </div>

        <div className="rounded-[var(--radius-card)] bg-surface-1 border border-border-subtle p-4 shadow-soft">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            {isEs ? "Partidos Evaluados" : "Final Games"}
          </div>
          <div className="text-body sm:text-heading font-black text-text-primary tabular-nums">
            {champion.final_games}
          </div>
          <div className="text-[11px] text-text-secondary mt-0.5">
            {isEs ? "Con resultado final" : "With official scores"}
          </div>
        </div>

        <div className="rounded-[var(--radius-card)] bg-surface-1 border border-border-subtle p-4 shadow-soft">
          <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            {isEs ? "Días Activo" : "Days Live"}
          </div>
          <div className="text-body sm:text-heading font-black text-text-primary tabular-nums">
            {champion.days_live != null ? Math.round(champion.days_live) : "—"}
          </div>
          <div className="text-[11px] text-text-secondary mt-0.5">
            {isEs ? "En competencia viva" : "In live competition"}
          </div>
        </div>
      </div>

      {/* Champion Specifications Footer */}
      <div className="rounded-[var(--radius-card)] bg-warning/10 border border-warning/30 p-4 text-caption text-warning flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="verified" className="h-4 w-4 text-warning shrink-0" />
          <span className="font-semibold">
            {isEs
              ? "Especificación: FiveThirtyEight Elo (K=20, Ventaja Local 60 pts, Carryover 0.75 a 1505, MOV exp 0.8, σ=14.14)."
              : "Spec: FiveThirtyEight Elo (K=20, Home Advantage 60 pts, Carryover 0.75 to 1505, MOV exp 0.8, σ=14.14)."}
          </span>
        </div>
        <span className="text-[11px] font-mono font-bold text-warning shrink-0">
          {isEs ? "Protegido como baseline" : "Protected baseline"}
        </span>
      </div>
    </div>
  );
}
