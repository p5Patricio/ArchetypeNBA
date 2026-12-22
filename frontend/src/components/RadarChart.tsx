"use client";

import { useEffect, useMemo, useState } from "react";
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

interface RadarChartProps {
  playerStats: {
    pts?: number;
    reb?: number;
    ast?: number;
    stl?: number;
    blk?: number;
    fg3m?: number;
    fg_pct?: number;
  };
  clusterStats?: {
    pts?: number;
    reb?: number;
    ast?: number;
    stl?: number;
    blk?: number;
    fg3m?: number;
    fg_pct?: number;
  };
  playerName?: string;
  clusterName?: string;
  className?: string;
}

function readCssVar(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.replace("#", "").trim();
  const normalized = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  if (/^[0-9a-fA-F]{6}$/.test(normalized)) {
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return color;
}

const MAX_VALS = {
  pts: 35,
  reb: 14,
  ast: 11,
  stl: 2.5,
  blk: 3.0,
  fg3m: 4.5,
  fg_pct: 0.65,
};

function normalizeStat(val?: number, max: number = 100): number {
  if (!val) return 0;
  return Math.min(Math.round((val / max) * 100), 100);
}

export function RadarChart({
  playerStats,
  clusterStats,
  playerName = "Jugador",
  clusterName,
  className = "",
}: RadarChartProps) {
  const { t } = usePreferences();
  const [themeColors, setThemeColors] = useState({
    textPrimary: "",
    textInverse: "",
    surfaceInverse: "",
    borderSubtle: "",
    surface3: "",
    accent: "",
    info: "",
  });

  useEffect(() => {
    const update = () => {
      setThemeColors({
        textPrimary: readCssVar("--text-primary"),
        textInverse: readCssVar("--text-inverse"),
        surfaceInverse: readCssVar("--surface-inverse"),
        borderSubtle: readCssVar("--border-subtle"),
        surface3: readCssVar("--surface-3"),
        accent: readCssVar("--accent"),
        info: readCssVar("--info"),
      });
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  const labels = useMemo(
    () => [
      t("radar_pts"),
      t("radar_reb"),
      t("radar_ast"),
      t("radar_stl"),
      t("radar_blk"),
      t("radar_3pm"),
      t("radar_fg_pct"),
    ],
    [t],
  );

  const playerScores = useMemo(
    () => [
      normalizeStat(playerStats.pts, MAX_VALS.pts),
      normalizeStat(playerStats.reb, MAX_VALS.reb),
      normalizeStat(playerStats.ast, MAX_VALS.ast),
      normalizeStat(playerStats.stl, MAX_VALS.stl),
      normalizeStat(playerStats.blk, MAX_VALS.blk),
      normalizeStat(playerStats.fg3m, MAX_VALS.fg3m),
      normalizeStat(playerStats.fg_pct, MAX_VALS.fg_pct),
    ],
    [playerStats],
  );

  const clusterScores = useMemo(
    () =>
      clusterStats
        ? [
            normalizeStat(clusterStats.pts, MAX_VALS.pts),
            normalizeStat(clusterStats.reb, MAX_VALS.reb),
            normalizeStat(clusterStats.ast, MAX_VALS.ast),
            normalizeStat(clusterStats.stl, MAX_VALS.stl),
            normalizeStat(clusterStats.blk, MAX_VALS.blk),
            normalizeStat(clusterStats.fg3m, MAX_VALS.fg3m),
            normalizeStat(clusterStats.fg_pct, MAX_VALS.fg_pct),
          ]
        : [50, 50, 50, 50, 50, 50, 50],
    [clusterStats],
  );

  const data = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: playerName,
          data: playerScores,
          backgroundColor: withAlpha(themeColors.accent, 0.25),
          borderColor: themeColors.accent,
          borderWidth: 3,
          pointBackgroundColor: themeColors.accent,
          pointBorderColor: themeColors.textPrimary,
          pointBorderWidth: 2,
          pointHoverBackgroundColor: themeColors.textPrimary,
          pointHoverBorderColor: themeColors.accent,
          pointRadius: 5,
        },
        {
          label: clusterName || t("radar_benchmark"),
          data: clusterScores,
          backgroundColor: withAlpha(themeColors.info, 0.15),
          borderColor: themeColors.info,
          borderWidth: 2,
          borderDash: [5, 5],
          pointBackgroundColor: themeColors.info,
          pointBorderColor: themeColors.textPrimary,
          pointBorderWidth: 2,
          pointRadius: 4,
        },
      ],
    }),
    [clusterName, clusterScores, labels, playerName, playerScores, t, themeColors],
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          angleLines: {
            color: themeColors.borderSubtle,
          },
          grid: {
            color: themeColors.surface3,
          },
          pointLabels: {
            color: themeColors.textPrimary,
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
            color: themeColors.textPrimary,
            font: {
              size: 12,
              weight: 700 as const,
            },
            padding: 16,
            boxWidth: 12,
          },
        },
        tooltip: {
          backgroundColor: themeColors.surfaceInverse,
          titleColor: themeColors.textInverse,
          bodyColor: themeColors.textInverse,
          borderColor: themeColors.borderSubtle,
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (context: TooltipItem<"radar">) => `${context.dataset.label}: ${context.raw}${t("radar_tooltip_suffix")}`,
          },
        },
      },
    }),
    [t, themeColors],
  );

  const benchmarkLabel = clusterName || t("radar_benchmark");
  const ariaLabel = `${playerName} vs ${benchmarkLabel}`;

  return (
    <div className={`rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-6 shadow-soft ${className}`}>
      <div className="h-72 sm:h-80 w-full" role="img" aria-label={ariaLabel}>
        <Radar data={data} options={options} />
      </div>
      <table className="sr-only-table">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th>Metric</th>
            <th>{playerName}</th>
            <th>{benchmarkLabel}</th>
          </tr>
        </thead>
        <tbody>
          {labels.map((label, idx) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{playerScores[idx]}</td>
              <td>{clusterScores[idx]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
