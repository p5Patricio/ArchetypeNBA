"use client";

import React, { useState, useEffect } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { Icon } from "@/components/icons/registry";
import Link from "next/link";
import { API_BASE } from "@/lib/api";

interface ContractDetail {
  player_id: number;
  player_name: string;
  team_abbreviation: string;
  team_name: string;
  annual_salary: number;
  salary_formatted: string;
  cap_hit_pct: number;
  contract_type: string;
  years_remaining: number;
  free_agency_year: number;
  cost_per_pt: number;
  cost_per_ws: number;
  surplus_value_rating: number;
  value_tier: string;
}

interface TeamPayroll {
  team_id: number;
  team_abbreviation: string;
  team_name: string;
  total_payroll: number;
  payroll_formatted: string;
  salary_cap: number;
  luxury_tax_threshold: number;
  cap_space: number;
  is_in_luxury_tax: boolean;
  top_contracts: ContractDetail[];
}

interface FinancialData {
  salary_cap_current: number;
  luxury_tax_current: number;
  top_bargain_contracts: ContractDetail[];
  top_salary_contracts: ContractDetail[];
  team_payrolls: TeamPayroll[];
}

import { PageHeader } from "@/components/PageHeader";
import { DataState } from "@/components/DataState";
export default function ContractsPage() {
  const { language, t } = usePreferences();
  const [activeTab, setActiveTab] = useState<"bargains" | "salaries" | "payrolls">("bargains");
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [data, setData] = useState<FinancialData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setRetryToken((prev) => prev + 1);
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/financial/contracts`)
      .then((res) => {
        if (!res.ok) throw new Error("LOAD_FAILED");
        return res.json();
      })
      .then((resData: FinancialData) => {
        if (cancelled) return;
        setData(resData);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error && err.message !== "LOAD_FAILED" ? err.message : "LOAD_FAILED");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [retryToken]);

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case "elite_bargain":
        return {
          label: language === "es" ? "Ganga Élite (S-Tier)" : "Elite Bargain (S-Tier)",
          color: "bg-success/10 text-success border-success/30",
        };
      case "high_value":
        return {
          label: language === "es" ? "Alto Valor (A-Tier)" : "High Value (A-Tier)",
          color: "bg-info/10 text-info border-info/30",
        };
      case "fair_value":
        return {
          label: language === "es" ? "Valor Justo" : "Fair Value",
          color: "bg-warning/10 text-warning border-warning/30",
        };
      default:
        return {
          label: language === "es" ? "Salario Elevado" : "Overpaid",
          color: "bg-danger/10 text-danger border-danger/30",
        };
    }
  };

  return (
    <div className="min-h-screen bg-surface-2 text-text-primary pb-20">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-caption font-bold text-text-secondary hover:text-text-primary transition-colors uppercase tracking-wider"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("nav_scouting_hub")}
        </Link>

        {/* Header Title Section with Cap Line Metrics */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border-subtle pb-6">
          <PageHeader icon="salary" title={t("page_contracts_title")} description={t("page_contracts_subtitle")} />

          {/* Salary Cap Metrics Cards */}
          {data && (
            <div className="flex items-center gap-2.5">
              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 px-4 py-2 shadow-soft text-right">
                <span className="block text-caption font-bold uppercase text-text-muted">
                  {language === "es" ? "Tope Salarial 24-25" : "Salary Cap 24-25"}
                </span>
                <span className="text-heading font-black font-mono text-success">
                  ${(data.salary_cap_current / 1000000).toFixed(1)}M
                </span>
              </div>
              <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 px-4 py-2 shadow-soft text-right">
                <span className="block text-caption font-bold uppercase text-text-muted">
                  {language === "es" ? "Límite Impuesto de Lujo" : "Luxury Tax Line"}
                </span>
                <span className="text-heading font-black font-mono text-warning">
                  ${(data.luxury_tax_current / 1000000).toFixed(1)}M
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Tab Navigation Pill Group */}
        <div
          className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3"
          role="group"
          aria-label={language === "es" ? "Secciones de contratos" : "Contract sections"}
        >
          <button
            type="button"
            aria-pressed={activeTab === "bargains"}
            onClick={() => setActiveTab("bargains")}
            className={`inline-flex items-center gap-1.5 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              activeTab === "bargains"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-primary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "bargains" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="star" className="h-3.5 w-3.5" aria-hidden="true" />
            {language === "es" ? "Mayores Gangas (Surplus Value)" : "Top Bargains (Surplus Value)"}
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "salaries"}
            onClick={() => setActiveTab("salaries")}
            className={`inline-flex items-center gap-1.5 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              activeTab === "salaries"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-primary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "salaries" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="salary" className="h-3.5 w-3.5" aria-hidden="true" />
            {language === "es" ? "Mayores Salarios (Supermax)" : "Top Supermax Salaries"}
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "payrolls"}
            onClick={() => setActiveTab("payrolls")}
            className={`inline-flex items-center gap-1.5 min-h-11 px-4 py-2 rounded-[var(--radius-lg)] text-caption font-bold transition-colors ${
              activeTab === "payrolls"
                ? "bg-accent text-[var(--text-inverse)] shadow-soft"
                : "bg-surface-1 text-text-primary hover:text-text-primary border border-border-subtle"
            }`}
          >
            {activeTab === "payrolls" ? <Icon name="check" className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <Icon name="teams" className="h-3.5 w-3.5" aria-hidden="true" />
            {language === "es" ? "Planillas de Franquicias" : "Franchise Payrolls"}
          </button>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 space-y-3">
            <div className="w-9 h-9 border-3 border-success/30 border-t-transparent rounded-full animate-spin" />
            <p className="text-caption font-bold text-text-secondary font-mono">
              {language === "es" ? "Cargando analítica financiera..." : "Loading financial analytics..."}
            </p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div role="alert" className="p-4 bg-danger/10 border border-danger/30 rounded-[var(--radius-card)] text-danger text-caption font-semibold flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <div>
                {error === "LOAD_FAILED"
                  ? (language === "es" ? "No se pudo cargar la analítica financiera." : "Failed to load financial analytics.")
                  : error}
              </div>
              <div className="font-normal text-text-secondary">
                {language === "es"
                  ? "Verifica que el servicio esté disponible y vuelve a intentarlo."
                  : "Check that the backend service is reachable and try again."}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-[var(--radius-lg)] bg-danger text-[var(--text-inverse)] font-bold hover:bg-danger/90 transition-colors shrink-0"
            >
              <Icon name="refresh" className="h-3.5 w-3.5" aria-hidden="true" />
              {language === "es" ? "Reintentar" : "Retry"}
            </button>
          </div>
        )}

        {/* TAB 1: Surplus Value Bargains */}
        {!loading &&
          !error &&
          data &&
          ((activeTab === "bargains" && data.top_bargain_contracts.length === 0) ||
            (activeTab === "salaries" && data.top_salary_contracts.length === 0) ||
            (activeTab === "payrolls" && data.team_payrolls.length === 0)) && <DataState variant="empty" />}
        {!loading && data && activeTab === "bargains" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.top_bargain_contracts.map((c, idx) => {
                const badge = getTierBadge(c.value_tier);
                return (
                  <div
                    key={`${c.player_id}-${idx}`}
                    className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between hover:border-success/30 hover:shadow-soft transition duration-200"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-caption font-mono font-bold text-text-muted">#{idx + 1}</span>
                            <span className="text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] bg-surface-2 text-text-primary font-mono">
                              {c.team_abbreviation}
                            </span>
                            <span className={`text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] border ${badge.color}`}>
                              {badge.label}
                            </span>
                          </div>
                          <h3 className="text-heading font-black text-text-primary mt-2">{c.player_name}</h3>
                          <p className="text-caption text-text-secondary mt-0.5">{c.contract_type}</p>
                        </div>

                        <div className="text-right">
                          <div className="text-heading font-black text-success font-mono">{c.salary_formatted}</div>
                          <div className="text-caption text-text-muted font-medium">{c.cap_hit_pct}% Cap</div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-5 pt-3 border-t border-border-subtle text-center">
                      <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                        <div className="text-caption uppercase text-text-muted font-bold">Surplus Score</div>
                        <div className="text-caption font-black text-success font-mono">{c.surplus_value_rating}/100</div>
                      </div>
                      <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                        <div className="text-caption uppercase text-text-muted font-bold">Cost / PT</div>
                        <div className="text-caption font-mono font-bold text-text-primary">${Math.round(c.cost_per_pt).toLocaleString()}</div>
                      </div>
                      <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                        <div className="text-caption uppercase text-text-muted font-bold">Cost / WS</div>
                        <div className="text-caption font-mono font-bold text-text-primary">${(c.cost_per_ws / 1000000).toFixed(1)}M</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Top Salaries */}
        {!loading && data && activeTab === "salaries" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.top_salary_contracts.map((c, idx) => (
                <div
                  key={`${c.player_id}-${idx}`}
                  className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft flex flex-col justify-between hover:border-warning/30 hover:shadow-soft transition duration-200"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-caption font-mono font-bold text-text-muted">#{idx + 1}</span>
                          <span className="text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] bg-surface-2 text-text-primary font-mono">
                            {c.team_abbreviation}
                          </span>
                          <span className="text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] bg-warning/10 text-warning border border-warning/30">
                            {c.contract_type}
                          </span>
                        </div>
                        <h3 className="text-heading font-black text-text-primary mt-2">{c.player_name}</h3>
                        <p className="text-caption text-text-secondary mt-0.5">
                          {c.years_remaining} {language === "es" ? "Años Restantes • Agente Libre" : "Years Left • Free Agent"}{" "}
                          {c.free_agency_year}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-heading font-black text-warning font-mono">{c.salary_formatted}</div>
                        <div className="text-caption text-text-muted font-medium">{c.cap_hit_pct}% Cap</div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-5 pt-3 border-t border-border-subtle text-center">
                    <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                      <div className="text-caption uppercase text-text-muted font-bold">Surplus Score</div>
                      <div className="text-caption font-black text-text-primary font-mono">{c.surplus_value_rating}/100</div>
                    </div>
                    <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                      <div className="text-caption uppercase text-text-muted font-bold">Cost / PT</div>
                      <div className="text-caption font-mono font-bold text-text-primary">${Math.round(c.cost_per_pt).toLocaleString()}</div>
                    </div>
                    <div className="bg-surface-2 p-2 rounded-[var(--radius-lg)] border border-border-subtle">
                      <div className="text-caption uppercase text-text-muted font-bold">Cost / WS</div>
                      <div className="text-caption font-mono font-bold text-text-primary">${(c.cost_per_ws / 1000000).toFixed(1)}M</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Franchise Payrolls */}
        {!loading && data && activeTab === "payrolls" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.team_payrolls.map((tm) => (
                <div
                  key={tm.team_id}
                  className={`rounded-[var(--radius-xl)] border bg-surface-1 p-6 shadow-soft transition-all ${
                    tm.is_in_luxury_tax ? "border-warning/30" : "border-border-subtle"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-caption font-semibold px-2 py-0.5 rounded-[var(--radius-xs)] bg-surface-2 text-text-primary font-mono">
                        {tm.team_abbreviation}
                      </span>
                      <h4 className="text-heading font-black text-text-primary mt-1">{tm.team_name}</h4>
                    </div>

                    <div className="text-right">
                      <div className="text-heading font-black text-text-primary font-mono">{tm.payroll_formatted}</div>
                      {tm.is_in_luxury_tax ? (
                        <span className="text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] bg-danger/10 text-danger border border-danger/30">
                          {language === "es" ? "En Impuesto de Lujo" : "Luxury Tax"}
                        </span>
                      ) : (
                        <span className="text-caption font-bold px-2 py-0.5 rounded-[var(--radius-xs)] bg-success/10 text-success border border-success/30">
                          {language === "es" ? "Bajo el Límite" : "Under Tax"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Cap Space / Over Cap Indicator */}
                  <div className="mt-4 p-2.5 bg-surface-2 rounded-[var(--radius-card)] flex items-center justify-between text-caption border border-border-subtle">
                    <span className="text-text-secondary font-medium">
                      {tm.cap_space >= 0
                        ? (language === "es" ? "Espacio Salarial:" : "Cap Space:")
                        : (language === "es" ? "Exceso Salarial:" : "Over Cap:")}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        tm.cap_space >= 0 ? "text-success" : "text-warning"
                      }`}
                    >
                      ${Math.abs(Math.round(tm.cap_space / 100000) / 10).toFixed(1)}M
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
