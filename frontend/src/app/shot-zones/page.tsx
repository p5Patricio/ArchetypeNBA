"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { ParallelShotZonesChart } from "@/components/ParallelShotZonesChart";
import {
  getParallelShotZones,
  type ParallelShotZonesResponse,
} from "@/lib/api";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";

import { PageHeader } from "@/components/PageHeader";
export default function ShotZonesPage() {
  const { language, t } = usePreferences();
  const [season, setSeason] = useState<string>("2023-24");
  const [data, setData] = useState<ParallelShotZonesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);
  const [retryToken, setRetryToken] = useState<number>(0);

  useEffect(() => {
    let isCancelled = false;
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const res = await getParallelShotZones(season);
        if (!isCancelled) {
          setData(res);
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "LOAD_FAILED"
          );
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isCancelled = true;
    };
  }, [season, retryToken]);

  const isEs = language === "es";

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      {/* Desktop sidebar offset wrapper */}
      <div className="">
        {/* ========================================================================= */}
        {/* HERO SECTION (Clean White / Warm Gradient consistent with ArchetypeNBA) */}
        {/* ========================================================================= */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-12 lg:py-16 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center text-center space-y-4">
              {/* Pill Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-1 text-caption font-black text-accent shadow-soft">
                <Icon name="shotZones" className="h-3.5 w-3.5 text-accent" />
                <span>
                  {isEs
                    ? "SCOUTING MULTIVARIABLE • COORDENADAS PARALELAS"
                    : "MULTIVARIATE SCOUTING • PARALLEL COORDINATES"}
                </span>
              </div>

              {/* Headline */}
              <PageHeader icon="shotZones" title={t("page_shot_zones_title")} description={t("page_shot_zones_subtitle")} />
</div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* MAIN CONTENT AREA */}
        {/* ========================================================================= */}
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
          {/* Loading State */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-24 space-y-4">
              <Icon name="refresh" className="h-10 w-10 text-accent animate-spin" />
              <p className="text-body font-bold text-text-secondary">
                {isEs
                  ? `Calculando splines y percentiles de la cohorte para la temporada ${season}...`
                  : `Computing splines and cohort percentiles for season ${season}...`}
              </p>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div role="alert" className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/10 p-6 text-center space-y-3">
              <Icon name="statusError" className="h-8 w-8 text-danger mx-auto" />
              <div className="text-body font-bold text-danger">
                {isEs ? "Error al cargar datos" : "Error loading data"}
              </div>
              <p className="text-caption text-danger max-w-md mx-auto">
                {error === "LOAD_FAILED"
                  ? (isEs
                    ? "No se pudieron cargar los datos de efectividad por zona."
                    : "Could not load shooting zone efficiency data.")
                  : error}
              </p>
              <button
                type="button"
                onClick={() => setRetryToken((prev) => prev + 1)}
                className="px-4 py-2 min-h-11 rounded-[var(--radius-lg)] bg-danger text-[var(--text-inverse)] text-caption font-bold hover:bg-danger/90 transition-colors inline-flex items-center gap-1.5"
              >
                <Icon name="refresh" className="h-3.5 w-3.5" aria-hidden="true" />
                {isEs ? "Reintentar" : "Retry"}
              </button>
            </div>
          )}

          {/* Chart View */}
          {!loading && !error && data && (
            <ParallelShotZonesChart
              players={data.players}
              leagueAverages={data.league_averages}
              presets={data.presets}
              currentSeason={season}
              onSeasonChange={setSeason}
            />
          )}
        </main>
      </div>
    </div>
  );
}
