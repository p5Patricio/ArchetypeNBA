"use client";

import React from "react";
import { type RoleChangeResponse } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface RoleHistoryTableProps {
  changes: RoleChangeResponse[];
}

export function RoleHistoryTable({ changes }: RoleHistoryTableProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  const getDecisionBadge = (decision: string) => {
    switch (decision.toLowerCase()) {
      case "promote":
      case "promoted":
        return {
          label: isEs ? "Promoción" : "Promotion",
          styles: "bg-success/10 text-success border-success/30",
          icon: "statusOk" as const,
        };
      case "demote":
      case "demoted":
        return {
          label: isEs ? "Degradación" : "Demotion",
          styles: "bg-warning/10 text-warning border-warning/30",
          icon: "demoted" as const,
        };
      case "retire":
      case "retired":
        return {
          label: isEs ? "Retiro" : "Retirement",
          styles: "bg-danger/10 text-danger border-danger/30",
          icon: "statusNegative" as const,
        };
      default:
        return {
          label: decision,
          styles: "bg-surface-2 text-text-primary border-border-subtle",
          icon: "timeline" as const,
        };
    }
  };

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-soft">
      <div className="flex items-center gap-2 mb-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-0.5 text-[11px] font-black text-accent">
          <Icon name="timeline" className="h-3 w-3 text-accent" />
          <span>{isEs ? "REGISTRO DE AUDITORÍA" : "AUDIT LOG"}</span>
        </div>
      </div>
      <h3 className="text-heading sm:text-title font-black text-text-primary tracking-tight">
        {isEs ? "Historial de Promociones y Retiros" : "Promotion & Retirement History"}
      </h3>
      <p className="text-caption sm:text-body text-text-secondary mt-1 mb-6">
        {isEs
          ? "Trazabilidad inmutable de cada decisión de ascenso a campeón o retiro de retadores basada en evidencia matemática."
          : "Immutable audit trail of every model promotion to champion or challenger retirement based on statistical gates."}
      </p>

      {changes.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border-subtle bg-surface-2 p-8 text-center">
          <Icon name="empty" className="mx-auto h-8 w-8 text-text-muted mb-2" />
          <p className="text-body font-semibold text-text-primary">
            {isEs ? "Sin cambios de rol registrados aún" : "No role transitions recorded yet"}
          </p>
          <p className="text-caption text-text-secondary mt-1 max-w-md mx-auto">
            {isEs
              ? "El campeón inaugural (elo_538) se mantiene en ejercicio y los retadores acumulan muestra hacia el umbral de 150 partidos."
              : "The inaugural champion (elo_538) remains active as challengers accumulate paired games toward the 150-game gate."}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="block md:hidden space-y-3">
            {changes.map((change, idx) => {
              const badge = getDecisionBadge(change.decision);
                            return (
                <div
                  key={idx}
                  className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 space-y-2 shadow-soft"
                >
                  <div className="flex items-center justify-between text-caption">
                    <span className="font-mono text-[11px] text-text-secondary">
                      {change.at
                        ? new Date(change.at).toLocaleDateString(isEs ? "es-MX" : "en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "—"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.styles}`}
                    >
                      <Icon name={badge.icon} className="h-3 w-3" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <div className="font-black text-body text-text-primary">{change.model}</div>

                  <p className="text-caption text-text-secondary leading-relaxed bg-surface-2 p-2.5 rounded-[var(--radius-lg)] border border-border-subtle">
                    {change.reason}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table
              className="w-full text-left text-caption text-text-primary"
              aria-label={
                isEs
                  ? "Historial de promociones y transiciones de la liga de modelos"
                  : "Model league promotion and role transition history"
              }
            >
              <caption className="sr-only">
                {isEs ? "Tabla de auditoría de modelos" : "Model audit ledger table"}
              </caption>
              <thead className="border-b border-border-subtle bg-surface-2 text-[11px] font-black uppercase tracking-wider text-text-secondary">
                <tr>
                  <th scope="col" className="px-3.5 py-3 rounded-l-xl">
                    {isEs ? "Fecha" : "Date"}
                  </th>
                  <th scope="col" className="px-3.5 py-3">
                    {isEs ? "Decisión" : "Decision"}
                  </th>
                  <th scope="col" className="px-3.5 py-3">
                    {isEs ? "Modelo" : "Model"}
                  </th>
                  <th scope="col" className="px-3.5 py-3 rounded-r-xl">
                    {isEs ? "Motivo / Justificación Matemática" : "Reason / Statistical Audit"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {changes.map((change, idx) => {
                  const badge = getDecisionBadge(change.decision);
                                    return (
                    <tr key={idx} className="hover:bg-surface-2 transition">
                      <td className="px-3.5 py-3 font-mono text-[11px] text-text-secondary whitespace-nowrap">
                        {change.at
                          ? new Date(change.at).toLocaleDateString(isEs ? "es-MX" : "en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.styles}`}
                        >
                          <Icon name={badge.icon} className="h-3 w-3" />
                          <span>{badge.label}</span>
                        </span>
                      </td>
                      <td className="px-3.5 py-3 font-bold text-text-primary whitespace-nowrap">
                        {change.model}
                      </td>
                      <td className="px-3.5 py-3 text-text-secondary leading-relaxed">{change.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
