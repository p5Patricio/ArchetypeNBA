"use client";

import React from "react";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";

interface PropsQuotaAlertProps {
  message?: string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function PropsQuotaAlert({
  message,
  onRetry,
  onDismiss,
  className = "",
}: PropsQuotaAlertProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`rounded-[var(--radius-xl)] border border-warning/30 bg-gradient-to-r from-warning/10 via-accent/10 to-warning/10 p-6 shadow-soft transition-all ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="rounded-[var(--radius-card)] bg-warning/10 p-3 text-warning shrink-0">
            <Icon name="risk" className="h-6 w-6 text-warning" />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h3 className="text-body sm:text-body font-black text-warning">
                {isEs
                  ? "Actualización pausada para proteger tus créditos de The Odds API"
                  : "Refresh paused to protect your monthly free Odds API credits"}
              </h3>
            </div>

            <p className="text-caption text-warning leading-relaxed max-w-2xl font-medium">
              {isEs
                ? "El guardián de créditos automáticos detectó que la cuota restante se encuentra cerca del piso de seguridad (25 créditos). Para evitar agotar el plan mensual gratuito de 500 créditos, las consultas en vivo han sido temporalmente pausadas."
                : "The automated credit guard detected that remaining quota is near the safety floor (25 credits). Live fetches have been paused to prevent exhausting your 500 requests/mo free tier."}
            </p>

            {message && (
              <div className="rounded-[var(--radius-lg)] bg-warning/10 px-3 py-1.5 text-[11px] font-mono text-warning border border-warning/30 max-w-xl">
                <span className="font-bold">{isEs ? "Detalle:" : "Detail:"}</span> {message}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-warning font-semibold">
              <span className="inline-flex items-center gap-1">
                <Icon name="date" className="h-3.5 w-3.5 text-warning" />
                <span>
                  {isEs
                    ? "Reinicio de cuota: 1º del próximo mes"
                    : "Quota resets: 1st of next month"}
                </span>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Icon name="sparkle" className="h-3.5 w-3.5 text-warning" />
                <span>
                  {isEs
                    ? "Los datos en caché siguen disponibles para análisis"
                    : "Cached slates remain fully available"}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-[var(--radius-lg)] border border-warning/30 bg-surface-1 px-3.5 py-2 text-caption font-bold text-warning shadow-soft hover:bg-warning/10 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning/50 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Icon name="refresh" className="h-3.5 w-3.5" />
              <span>{isEs ? "Reintentar" : "Retry"}</span>
            </button>
          )}

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-[var(--radius-lg)] px-3 py-2 text-caption font-semibold text-warning hover:bg-warning/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning/50 cursor-pointer"
            >
              {isEs ? "Descartar" : "Dismiss"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
