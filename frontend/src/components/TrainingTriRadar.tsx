"use client";

import React, { useEffect, useState } from "react";
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  type TooltipItem,
} from "chart.js";
import { Radar } from "react-chartjs-2";
import { usePreferences } from "@/context/PreferencesContext";

ChartJS.register(
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

interface TrainingTriRadarProps {
  labels: string[];
  playerValues: number[];
  benchmarkValues: number[];
  projectedValues: number[];
  playerName?: string;
  positionLabel?: string;
  className?: string;
}

interface RadarThemeTokens {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderSubtle: string;
  borderStrong: string;
  surface1: string;
  accent: string;
  info: string;
}

function withAlpha(color: string, alpha: number): string {
  const clean = color.trim();
  if (clean.startsWith("#")) {
    const raw = clean.slice(1);
    const full =
      raw.length === 3
        ? raw
            .split("")
            .map((c) => c + c)
            .join("")
        : raw;
    if (/^[0-9a-fA-F]{6}$/.test(full)) {
      const r = parseInt(full.slice(0, 2), 16);
      const g = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return clean;
}

function readThemeTokens(): RadarThemeTokens {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  return {
    textPrimary: read("--text-primary"),
    textSecondary: read("--text-secondary"),
    textMuted: read("--text-muted"),
    borderSubtle: read("--border-subtle"),
    borderStrong: read("--border-strong"),
    surface1: read("--surface-1"),
    accent: read("--accent"),
    info: read("--info"),
  };
}

export function TrainingTriRadar({
  labels,
  playerValues,
  benchmarkValues,
  projectedValues,
  playerName,
  positionLabel,
  className = "",
}: TrainingTriRadarProps) {
  const { t } = usePreferences();
  const [tokens, setTokens] = useState<RadarThemeTokens | null>(null);

  useEffect(() => {
    const update = () => setTokens(readThemeTokens());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const resolvedPlayer = playerName || t("training_radar_default_player");
  const resolvedPos = positionLabel || t("training_radar_default_pos");

  const resolvedLabels =
    labels && labels.length > 0
      ? labels
      : [
          t("training_radar_scoring"),
          t("training_radar_rebounding"),
          t("training_radar_playmaking"),
          t("training_radar_shooting"),
          t("training_radar_defense"),
          t("training_radar_efficiency"),
        ];

  // Normalize values (0 to 100)
  const normPlayer = playerValues.map((v) => Math.round(v * 100));
  const normBench = benchmarkValues.map((v) => Math.round(v * 100));
  const normProj = projectedValues.map((v) => Math.round(v * 100));

  const ariaLabel = t("training_radar_aria", {
    player: resolvedPlayer,
    pos: resolvedPos,
  });

  const data = tokens
    ? {
        labels: resolvedLabels,
        datasets: [
          {
            label: `${resolvedPlayer} (${t("training_radar_player")})`,
            data: normPlayer,
            backgroundColor: withAlpha(tokens.accent, 0.22),
            borderColor: tokens.accent,
            borderWidth: 2.5,
            pointBackgroundColor: tokens.accent,
            pointBorderColor: tokens.surface1,
            pointBorderWidth: 2,
            pointRadius: 4,
          },
          {
            label: `${t("training_radar_benchmark")} (${resolvedPos})`,
            data: normBench,
            backgroundColor: withAlpha(tokens.textMuted, 0.14),
            borderColor: tokens.textMuted,
            borderWidth: 2,
            borderDash: [5, 5],
            pointBackgroundColor: tokens.textMuted,
            pointBorderColor: tokens.surface1,
            pointBorderWidth: 1.5,
            pointRadius: 3,
          },
          {
            label: t("training_radar_projected"),
            data: normProj,
            backgroundColor: withAlpha(tokens.info, 0.2),
            borderColor: tokens.info,
            borderWidth: 2.5,
            pointBackgroundColor: tokens.info,
            pointBorderColor: tokens.surface1,
            pointBorderWidth: 2,
            pointRadius: 4,
          },
        ],
      }
    : null;

  const options = tokens
    ? {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            angleLines: {
              color: tokens.borderSubtle,
            },
            grid: {
              color: tokens.borderSubtle,
            },
            pointLabels: {
              color: tokens.textPrimary,
              font: {
                size: 12,
                weight: 700 as const,
              },
            },
            ticks: {
              display: false,
              max: 100,
              min: 0,
              stepSize: 20,
            },
          },
        },
        plugins: {
          legend: {
            position: "bottom" as const,
            labels: {
              color: tokens.textSecondary,
              font: {
                size: 12,
                weight: 700 as const,
              },
              padding: 14,
              boxWidth: 12,
            },
          },
          tooltip: {
            backgroundColor: tokens.surface1,
            titleColor: tokens.textPrimary,
            bodyColor: tokens.textSecondary,
            borderColor: tokens.borderStrong,
            borderWidth: 1,
            padding: 10,
            callbacks: {
              label: (context: TooltipItem<"radar">) =>
                `${context.dataset.label}: ${context.raw}${t("training_radar_tooltip_suffix")}`,
            },
          },
        },
      }
    : null;

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={`relative h-72 sm:h-84 w-full ${className}`}
    >
      {data && options ? <Radar data={data} options={options} /> : null}
      <table className="sr-only-table">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">{t("chart_table_category")}</th>
            <th scope="col">{resolvedPlayer}</th>
            <th scope="col">{t("training_radar_benchmark")}</th>
            <th scope="col">{t("training_radar_projected")}</th>
          </tr>
        </thead>
        <tbody>
          {resolvedLabels.map((lbl, idx) => (
            <tr key={`${lbl}-${idx}`}>
              <td>{lbl}</td>
              <td>{normPlayer[idx] ?? 0}%</td>
              <td>{normBench[idx] ?? 0}%</td>
              <td>{normProj[idx] ?? 0}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
