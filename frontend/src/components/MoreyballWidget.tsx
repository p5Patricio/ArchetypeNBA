"use client";

import React from "react";
import { type MoreyballMetricsResponse } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

interface MoreyballWidgetProps {
  data: MoreyballMetricsResponse;
  className?: string;
}

export function MoreyballWidget({ data, className = "" }: MoreyballWidgetProps) {
  const { language } = usePreferences();

  const moreyPercent = Math.round(data.moreyball_index * 100);
  const rimPercent = Math.round(data.rim_frequency * 100);
  const midPercent = Math.round(data.midrange_frequency * 100);
  const threePercent = Math.round(data.three_frequency * 100);

  const isElite = data.moreyball_index >= 0.80;

  return (
    <div className={`rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-5 ${className}`}>
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-[var(--radius-lg)] bg-success/10 border border-success/30 text-success">
              <Icon name="efficiency" className="h-4 w-4" />
            </span>
            <h3 className="text-body font-extrabold tracking-tight text-text-primary">
              {language === "es" ? "Índice de Moreyball & Optimización de Tiro" : "Moreyball Shot Optimization Index"}
            </h3>
          </div>
          <p className="text-caption font-medium text-text-secondary mt-1">
            {language === "es"
              ? "Proporción de tiros eficientes (Aro + Triples) frente a la media distancia ineficiente."
              : "Proportion of high-efficiency attempts (Rim + 3-Pointers) vs inefficient mid-range shots."}
          </p>
        </div>

        <span
          className={`self-start sm:self-auto rounded-full border px-3 py-1 text-caption font-black ${
            isElite
              ? "border-success/30 bg-success/10 text-success"
              : "border-accent/30 bg-accent/10 text-accent"
          }`}
        >
          {data.moreyball_grade}
        </span>
      </div>

      {/* Main Meter & Score */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        
        {/* Main Moreyball Percentage Box */}
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 text-center">
          <span className="text-caption uppercase font-bold text-text-muted">
            {language === "es" ? "Volumen Moreyball" : "Moreyball Ratio"}
          </span>
          <div className="font-mono text-title font-black text-text-primary mt-0.5">
            {moreyPercent}%
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-3">
            <div
              className={`h-full w-full rounded-full origin-left ${
                isElite ? "bg-success" : "bg-accent"
              }`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, moreyPercent / 100))})` }}
            />
          </div>
        </div>

        {/* Expected Points Per Shot */}
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 text-center">
          <span className="text-caption uppercase font-bold text-text-muted">
            {language === "es" ? "Puntos Esperados por Tiro" : "Expected Points Per Shot"}
          </span>
          <div className="font-mono text-title font-black text-success mt-0.5">
            {data.expected_points_per_shot.toFixed(2)}
          </div>
          <span className="text-caption font-semibold text-text-secondary">
            {language === "es" ? "Media NBA: 1.08 xPPS" : "NBA Avg: 1.08 xPPS"}
          </span>
        </div>

        {/* Shot Quality Index (SQI) */}
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 text-center">
          <span className="text-caption uppercase font-bold text-text-muted">
            {language === "es" ? "Shot Quality Index (SQI)" : "Shot Quality Index (SQI)"}
          </span>
          <div className="font-mono text-title font-black text-info mt-0.5">
            {data.shot_quality_index.toFixed(1)}
          </div>
          <span className="text-caption font-semibold text-info">
            {language === "es" ? "Percentil Élite" : "Elite Percentile"}
          </span>
        </div>

      </div>

      {/* 3-Zone Shot Distribution Breakdown Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-caption font-bold text-text-primary">
          <span>{language === "es" ? "Desglose por Zona de Tiro" : "Shot Zone Distribution"}</span>
          <span className="text-text-muted text-caption font-normal">
            {language === "es" ? "100% de tiros intentados" : "100% of field goal attempts"}
          </span>
        </div>

        {/* Segmented Stacked Bar */}
        <div
          className="h-4 w-full overflow-hidden rounded-full bg-surface-2 flex shadow-inner"
          role="img"
          aria-label={`${language === "es" ? "Distribución de tiros" : "Shot distribution"}: ${language === "es" ? "Aro" : "Rim"} ${rimPercent}%, ${language === "es" ? "Media distancia" : "Mid-range"} ${midPercent}%, ${language === "es" ? "Triples" : "3-pointers"} ${threePercent}%`}
        >
          <div
            className="h-full bg-info"
            style={{ width: `${rimPercent}%` }}
            title={`${language === "es" ? "Aro (<5ft)" : "Rim (<5ft)"}: ${rimPercent}%`}
          />
          <div
            className="h-full bg-warning"
            style={{ width: `${midPercent}%` }}
            title={`${language === "es" ? "Media Distancia (10-22ft)" : "Mid-Range (10-22ft)"}: ${midPercent}%`}
          />
          <div
            className="h-full bg-accent"
            style={{ width: `${threePercent}%` }}
            title={`${language === "es" ? "Triples (>22ft)" : "3-Pointers (>22ft)"}: ${threePercent}%`}
          />
        </div>

        {/* Zone Labels Grid */}
        <div className="grid grid-cols-3 gap-2 pt-2 text-caption">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-info shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold text-text-primary">{language === "es" ? "Aro (<5ft)" : "Rim (<5ft)"}</div>
              <div className="font-mono text-caption text-text-secondary">
                {rimPercent}% {language === "es" ? "de tiros" : "of shots"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-warning shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold text-text-primary">{language === "es" ? "Media Distancia" : "Mid-Range"}</div>
              <div className="font-mono text-caption text-text-secondary">
                {midPercent}% {language === "es" ? "de tiros" : "of shots"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-[var(--radius-sm)] bg-accent shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold text-text-primary">{language === "es" ? "Triples (>22ft)" : "3-Pointers"}</div>
              <div className="font-mono text-caption text-text-secondary">
                {threePercent}% {language === "es" ? "de tiros" : "of shots"}
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
