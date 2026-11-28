"use client";

import React, { useState } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

export function HowToReadPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const { language } = usePreferences();
  const isEs = language === "es";

  return (
    <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 overflow-hidden shadow-soft transition-all">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between p-6 sm:p-7 text-left hover:bg-surface-2 transition cursor-pointer focus-visible:ring-2 focus-visible:ring-accent/50 outline-none"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-accent/10 text-accent shrink-0">
            <Icon name="docs" className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-body sm:text-heading font-black text-text-primary">
              {isEs ? "¿Cómo interpretar la Liga de Modelos?" : "How to Read the Model League?"}
            </h3>
            <p className="text-caption text-text-secondary">
              {isEs
                ? "Reglas estadísticas, métricas de decisión e intervalos bootstrap explicados sin tecnicismos."
                : "Statistical gates, scoring rules, and bootstrap intervals explained in plain language."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-caption font-bold text-text-secondary shrink-0">
          <span>{isOpen ? (isEs ? "Ocultar" : "Collapse") : isEs ? "Ver guía" : "Expand guide"}</span>
          {isOpen ? <Icon name="chevronUp" className="h-4 w-4" /> : <Icon name="chevronDown" className="h-4 w-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="px-6 pb-6 sm:px-8 sm:pb-8 pt-2 border-t border-border-subtle text-caption sm:text-body text-text-secondary space-y-4 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Box 1: Ganancia de Log-Loss */}
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-1.5">
              <div className="font-bold text-text-primary flex items-center gap-1.5">
                <Icon name="statusOk" className="h-4 w-4 text-success shrink-0" />
                <span>{isEs ? "Ganancia de Log-Loss Positiva (> 0)" : "Positive Log-Loss Gain (> 0)"}</span>
              </div>
              <p className="text-caption leading-relaxed text-text-secondary">
                {isEs
                  ? "Log-loss (entropía cruzada) premia la calibración probabilística honesta. Una ganancia positiva indica que el retador asignó probabilidades más certeras al ganador real del partido que el campeón actual."
                  : "Log-loss evaluates true probabilistic calibration. A positive gain indicates the challenger assigned higher probabilities to the actual game winners compared to the champion."}
              </p>
            </div>

            {/* Box 2: El Intervalo de Confianza debe superar 0 */}
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-1.5">
              <div className="font-bold text-text-primary flex items-center gap-1.5">
                <Icon name="fairness" className="h-4 w-4 text-accent shrink-0" />
                <span>{isEs ? "El Intervalo del 95% no debe cruzar cero" : "95% CI Must Not Cross Zero"}</span>
              </div>
              <p className="text-caption leading-relaxed text-text-secondary">
                {isEs
                  ? "Si el intervalo de confianza del 95% cruza la línea vertical de 0.0 (CI low ≤ 0), la aparente ventaja podría ser simple suerte o ruido. Sólo se autoriza la promoción cuando todo el intervalo está a la derecha del cero."
                  : "If the 95% bootstrap confidence interval touches or crosses 0.0, the edge could be variance or luck. Promotion strictly requires the entire interval to sit above zero."}
              </p>
            </div>

            {/* Box 3: Por qué toma semanas */}
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-1.5">
              <div className="font-bold text-text-primary flex items-center gap-1.5">
                <Icon name="insight" className="h-4 w-4 text-warning shrink-0" />
                <span>{isEs ? "Por qué se requieren semanas (n ≥ 150)" : "Why It Takes Weeks (n ≥ 150)"}</span>
              </div>
              <p className="text-caption leading-relaxed text-text-secondary">
                {isEs
                  ? "En muestras de 20 a 50 partidos la varianza de la NBA domina los resultados. Exigir un mínimo de 150 partidos pares y al menos 14 días en vivo protege al sistema de falsos positivos."
                  : "Over 20–50 games NBA variance dominates the scores. Requiring at least 150 paired games and 14 days prevents noise-driven promotions."}
              </p>
            </div>

            {/* Box 4: Comparación vs Mercado Sharp */}
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 space-y-1.5">
              <div className="font-bold text-text-primary flex items-center gap-1.5">
                <Icon name="risk" className="h-4 w-4 text-info shrink-0" />
                <span>{isEs ? "Referencia con el Cierre Sharp" : "Benchmark vs Sharp Market"}</span>
              </div>
              <p className="text-caption leading-relaxed text-text-secondary">
                {isEs
                  ? "El cierre sin margen (de-vigged) de Pinnacle es el consenso más eficiente del planeta. Evaluamos periódicamente el Brier score de nuestros modelos contra ese estándar para saber si nos acercamos a la frontera de eficiencia."
                  : "Pinnacle's de-vigged closing price is the sharpest probability consensus in sports. We track the Brier gap against Pinnacle to measure distance to the market efficiency frontier."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
