"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { usePreferences } from "@/context/PreferencesContext";
import { getLeague, type LeagueResponse } from "@/lib/api";
import { ChampionCard } from "@/components/league/ChampionCard";
import { ChallengerCard } from "@/components/league/ChallengerCard";
import { RoleHistoryTable } from "@/components/league/RoleHistoryTable";
import { ProposalInfoCard } from "@/components/league/ProposalInfoCard";
import { HowToReadPanel } from "@/components/league/HowToReadPanel";
import { Icon } from "@/components/icons/registry";

import { PageHeader } from "@/components/PageHeader";
export default function ModelLeaguePage() {
  const { language, t } = usePreferences();
  const isEs = language === "es";

  const [data, setData] = useState<LeagueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const formatUpdateTime = useCallback((date: Date) => {
    return date.toLocaleTimeString(isEs ? "es-MX" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }, [isEs]);

  const fetchLeagueData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await getLeague();
      setData(res);
      setLastUpdated(formatUpdateTime(new Date()));
    } catch (err: unknown) {
      console.error("Error fetching model league data:", err);
      setError(
        err instanceof Error
          ? err.message
          : isEs
          ? "No se pudo cargar la información de la Liga de Modelos."
          : "Failed to load Model League data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isEs, formatUpdateTime]);

  useEffect(() => {
    fetchLeagueData();
  }, [fetchLeagueData]);

  // Auto-refresh every 5 minutes while visible
  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null;

    const tick = () => {
      if (document.visibilityState === "visible") {
        fetchLeagueData(true);
      }
    };

    intervalId = setInterval(tick, 300000); // 5 minutes

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (intervalId) clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchLeagueData]);

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      {/* Main Container offset for desktop sidebar */}
      <main className="">
        {/* ========================================================================= */}
        {/* HERO SECTION */}
        {/* ========================================================================= */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-accent/10 via-surface-2 to-surface-1 py-10 lg:py-14 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-3">
                {/* Pill Badge */}
                <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3.5 py-1 text-caption font-black text-accent shadow-soft">
                  <Icon name="league" className="h-3.5 w-3.5 text-accent" />
                  <span>
                    {isEs
                      ? "LIGA CUANTITATIVA DE MODELOS • GOBERNANZA ESTADÍSTICA"
                      : "QUANT MODEL LEAGUE • STATISTICAL GOVERNANCE"}
                  </span>
                </div>

                {/* Headline */}
                <PageHeader icon="league" title={t("page_league_title")} description={t("page_league_subtitle")} />
</div>

              {/* Action Controls & Update Status */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
                {lastUpdated && (
                  <div
                    className="flex items-center gap-1.5 text-caption text-text-secondary bg-surface-1 border border-border-subtle px-3 py-2 rounded-[var(--radius-card)] shadow-soft font-mono"
                    aria-live="polite"
                  >
                    <Icon name="clock" className="h-3.5 w-3.5 text-text-muted" />
                    <span>
                      {isEs ? "Actualizado:" : "Updated:"} {lastUpdated}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => fetchLeagueData(true)}
                  disabled={refreshing || loading}
                  aria-label={isEs ? "Actualizar liga de modelos" : "Refresh model league"}
                  className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 px-4 py-2 text-caption font-bold text-text-primary shadow-soft hover:border-accent/30 hover:bg-accent/10 transition-all inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer focus-visible:ring-2 focus-visible:ring-accent/50 outline-none"
                >
                  <Icon name="refresh"
                    className={`h-3.5 w-3.5 text-text-secondary ${refreshing ? "animate-spin text-accent" : ""}`}
                  />
                  <span>
                    {refreshing
                      ? isEs
                        ? "Actualizando..."
                        : "Refreshing..."
                      : isEs
                      ? "Actualizar"
                      : "Refresh"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Global Error Banner */}
        {error && (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6">
            <div className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/10 p-4 shadow-soft flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-caption sm:text-body font-bold text-danger">
                <Icon name="statusError" className="h-5 w-5 text-danger shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchLeagueData(true)}
                className="text-caption font-black text-danger hover:text-danger underline cursor-pointer"
              >
                {isEs ? "Reintentar" : "Retry"}
              </button>
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {/* 1. Collapsible Educational Panel */}
          <section aria-labelledby="guide-heading">
            <h2 id="guide-heading" className="sr-only">
              {isEs ? "Guía de Lectura" : "Reading Guide"}
            </h2>
            <HowToReadPanel />
          </section>

          {/* 2. Active Champion Header Card */}
          <section aria-labelledby="champion-heading">
            <h2 id="champion-heading" className="sr-only">
              {isEs ? "Modelo Campeón" : "Champion Model"}
            </h2>
            <ChampionCard champion={data?.champion} loading={loading} />
          </section>

          {/* 3. Shadow Challengers Section */}
          <section aria-labelledby="challengers-heading" className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="challengers-heading" className="text-heading sm:text-title font-black text-text-primary tracking-tight">
                  {isEs ? "Retadores en Sombra (Shadow Challengers)" : "Active Shadow Challengers"}
                </h2>
                <p className="text-caption sm:text-body text-text-secondary mt-0.5">
                  {isEs
                    ? "Modelos evaluados partido a partido en pares idénticos contra el campeón para auditar ventaja predictiva pura."
                    : "Models evaluated game-by-game on paired outcomes against the champion to audit statistical skill."}
                </p>
              </div>
              <span className="text-caption font-mono font-bold bg-surface-2 text-text-secondary px-3 py-1 rounded-[var(--radius-lg)] border border-border-subtle">
                {data?.challengers?.length || 0} {isEs ? "retadores" : "challengers"}
              </span>
            </div>

            {loading ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-64 bg-surface-2 rounded-[var(--radius-xl)]" />
              </div>
            ) : !data?.challengers || data.challengers.length === 0 ? (
              <div className="rounded-[var(--radius-xl)] border border-dashed border-border-subtle bg-surface-1 p-8 text-center">
                <Icon name="compare" className="mx-auto h-8 w-8 text-text-muted mb-2" />
                <p className="text-body font-semibold text-text-primary">
                  {isEs ? "No hay retadores en sombra activos" : "No active shadow challengers"}
                </p>
                <p className="text-caption text-text-secondary mt-1 max-w-sm mx-auto">
                  {isEs
                    ? "El laboratorio de candidatos propondrá nuevos modelos automáticamente en la próxima corrida de optimización."
                    : "The candidate lab will automatically propose new models during its weekly search run."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {data.challengers.map((challenger) => (
                  <ChallengerCard key={challenger.model_id} challenger={challenger} />
                ))}
              </div>
            )}
          </section>

          {/* 4. Candidate Proposal Information */}
          <section aria-labelledby="proposal-heading">
            <h2 id="proposal-heading" className="sr-only">
              {isEs ? "Propuestas de Candidatos" : "Candidate Proposals"}
            </h2>
            <ProposalInfoCard
              lastProposal={data?.last_proposal}
              lastProposalSummary={data?.last_proposal_summary}
            />
          </section>

          {/* 5. Promotion & Role Transition History */}
          <section aria-labelledby="history-heading">
            <h2 id="history-heading" className="sr-only">
              {isEs ? "Historial de Cambios de Rol" : "Role Transition History"}
            </h2>
            <RoleHistoryTable changes={data?.changes || []} />
          </section>
        </div>
      </main>
    </div>
  );
}
