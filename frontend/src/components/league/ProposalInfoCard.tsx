"use client";

import React from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface ProposalInfoCardProps {
  lastProposal?: string | null;
  lastProposalSummary?: string | null;
}

export function ProposalInfoCard({
  lastProposal,
  lastProposalSummary,
}: ProposalInfoCardProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-accent/10 text-accent shrink-0">
            <Icon name="experimental" className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-body sm:text-heading font-black text-text-primary">
              {isEs ? "Laboratorio de Candidatos & Búsqueda Automática" : "Candidate Lab & Automated Search"}
            </h3>
            <p className="text-caption text-text-secondary">
              {isEs
                ? "Evaluación semanal de arquitecturas de modelos (presupuesto de 4 minutos por corrida)."
                : "Weekly candidate architecture evaluation (4-minute computational budget)."}
            </p>
          </div>
        </div>

        {lastProposal && (
          <div className="flex items-center gap-1.5 text-caption text-text-secondary bg-surface-2 border border-border-subtle px-3 py-1.5 rounded-[var(--radius-lg)] font-mono">
            <Icon name="date" className="h-3.5 w-3.5 text-text-muted" />
            <span>
              {isEs ? "Última propuesta:" : "Last proposal:"}{" "}
              {new Date(lastProposal).toLocaleDateString(isEs ? "es-MX" : "en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
        )}
      </div>

      <div className="rounded-[var(--radius-card)] bg-surface-2 border border-border-subtle p-4 text-caption text-text-secondary leading-relaxed space-y-2">
        <div className="font-semibold text-text-primary flex items-center gap-1.5">
          <Icon name="engine" className="h-4 w-4 text-accent" />
          <span>{isEs ? "Metodología Walk-Forward Time-Split:" : "Walk-Forward Time-Split Protocol:"}</span>
        </div>
        <p>
          {isEs
            ? "El laboratorio entrena sobre temporadas históricas [T-9, T-2] y valida estrictamente en hold-out [T-1, T]. Se evalúan 40 configuraciones Elo aleatorias más modelos de regresión ridge y logística con 12 variables sin filtraciones (leak-free)."
            : "The lab selects hyperparameter configurations across seasons [T-9, T-2] and tests strictly on out-of-sample hold-out [T-1, T]. It benchmarks 40 random Elo seeds alongside ridge/logistic models over 12 leak-free features."}
        </p>

        {lastProposalSummary ? (
          <div className="pt-2 border-t border-border-subtle">
            <span className="font-bold text-text-primary block mb-0.5">
              {isEs ? "Resumen de la última propuesta:" : "Proposal summary:"}
            </span>
            <p className="font-mono text-[11px] text-text-primary bg-surface-1 p-2.5 rounded-[var(--radius-lg)] border border-border-subtle">
              {lastProposalSummary}
            </p>
          </div>
        ) : (
          <div className="pt-2 text-text-secondary italic">
            {isEs
              ? "No se han propuesto nuevos candidatos en la ventana reciente; el retador en sombra actual continúa acumulando partidos."
              : "No new candidates were proposed recently; current shadow challenger continues gathering paired games."}
          </div>
        )}
      </div>
    </div>
  );
}
