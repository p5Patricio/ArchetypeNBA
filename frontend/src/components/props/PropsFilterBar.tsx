"use client";

import React, { useState } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

export type StatCategory = "ALL" | "POINTS" | "REBOUNDS" | "ASSISTS" | "PRA";
export type SortOption = "EV_DESC" | "EDGE_DESC" | "LINE_DESC";
export type ViewMode = "cards" | "table";

interface PropsFilterBarProps {
  selectedCategory: StatCategory;
  onSelectCategory: (cat: StatCategory) => void;
  onlyValuePicks: boolean;
  onToggleOnlyValue: (val: boolean) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (view: ViewMode) => void;
  totalFilteredCount: number;
}

const CATEGORIES: StatCategory[] = ["ALL", "POINTS", "REBOUNDS", "ASSISTS", "PRA"];

export function PropsFilterBar({
  selectedCategory,
  onSelectCategory,
  onlyValuePicks,
  onToggleOnlyValue,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  totalFilteredCount,
}: PropsFilterBarProps) {
  const { language } = usePreferences();
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const isEs = language === "es";

  const statCategoryLabels: Record<StatCategory, { es: string; en: string }> = {
    ALL: { es: "Todas", en: "All" },
    POINTS: { es: "Puntos (PTS)", en: "Points (PTS)" },
    REBOUNDS: { es: "Rebotes (REB)", en: "Rebounds (REB)" },
    ASSISTS: { es: "Asistencias (AST)", en: "Assists (AST)" },
    PRA: { es: "PTS + REB + AST", en: "PTS + REB + AST" },
  };

  const activeFiltersCount =
    (selectedCategory !== "ALL" ? 1 : 0) +
    (onlyValuePicks ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <nav
      aria-label={isEs ? "Filtros y ordenación de props" : "Props filters and sorting"}
      className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-4 sm:p-5 shadow-soft space-y-4"
    >
      {/* Top Row: Horizontally scrollable Category Chips & Mobile disclosure button / Desktop Value Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Category Pills (Full width on Mobile with scroll hint fade, flex-1 on Desktop) */}
        <div className="relative w-full md:w-auto flex-1 min-w-0">
          <div
            role="tablist"
            aria-label={isEs ? "Categorías de estadísticas" : "Stat categories"}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none no-scrollbar -mx-2 px-2 sm:mx-0 sm:px-0"
          >
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-[var(--radius-lg)] text-caption font-bold transition-all border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer ${
                    isSelected
                      ? "bg-surface-3 text-text-primary border-border-strong shadow-soft font-black"
                      : "border-border-subtle bg-surface-2 text-text-primary hover:bg-surface-2 hover:text-text-primary"
                  }`}
                >
                  {statCategoryLabels[cat][isEs ? "es" : "en"]}
                </button>
              );
            })}
          </div>

          {/* Right-edge subtle fade hint on mobile */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-surface-2 to-transparent md:hidden"
          />
        </div>

        {/* Mobile Disclosure Button (< 768px): on its own line beneath chips */}
        <div className="flex items-center justify-end md:hidden">
          <button
            type="button"
            onClick={() => setIsMobileExpanded((prev) => !prev)}
            aria-expanded={isMobileExpanded}
            aria-label={isEs ? "Alternar panel de filtros y búsqueda" : "Toggle filters and search panel"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 text-caption font-bold text-text-primary hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
          >
            <Icon name="filters" className="h-3.5 w-3.5 text-text-secondary" />
            <span>{isEs ? "Filtros" : "Filters"}</span>
            {activeFiltersCount > 0 && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-black text-text-inverse">
                {activeFiltersCount}
              </span>
            )}
            {isMobileExpanded ? (
              <Icon name="chevronUp" className="h-3.5 w-3.5 text-text-muted" />
            ) : (
              <Icon name="chevronDown" className="h-3.5 w-3.5 text-text-muted" />
            )}
          </button>
        </div>

        {/* Desktop Value Toggle (Visible on md+) */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <label className="relative inline-flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyValuePicks}
              onChange={(e) => onToggleOnlyValue(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-surface-3 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-1 after:border-border-subtle after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-success focus-visible:ring-2 focus-visible:ring-success/50"></div>
            <span className="ml-2.5 text-caption font-bold text-text-primary flex items-center gap-1.5">
              <Icon name="hot" className="h-3.5 w-3.5 text-success" />
              <span>{isEs ? "Solo EV del modelo > 0" : "Only model EV > 0"}</span>
            </span>
          </label>
        </div>
      </div>

      {/* Secondary Controls: Search, Sort, View Toggle, Mobile Controls */}
      <div
        className={`${
          isMobileExpanded ? "block" : "hidden"
        } md:block pt-3 border-t border-border-subtle transition-all`}
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Mobile Only: Value Toggle when expanded */}
          <div className="md:hidden pb-1 flex items-center justify-between">
            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyValuePicks}
                onChange={(e) => onToggleOnlyValue(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-surface-3 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-1 after:border-border-subtle after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-success"></div>
              <span className="ml-2 text-caption font-bold text-text-primary flex items-center gap-1">
                <Icon name="hot" className="h-3.5 w-3.5 text-success" />
                <span>{isEs ? "Solo EV del modelo > 0" : "Only model EV > 0"}</span>
              </span>
            </label>

            <span className="text-[11px] font-bold text-text-muted tabular-nums">
              {totalFilteredCount} {isEs ? "props" : "props"}
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-72 lg:w-80">
            <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label={isEs ? "Buscar jugador o equipo" : "Search player or team"}
              placeholder={
                isEs
                  ? "Buscar jugador o equipo (ej. Luka, LAL)..."
                  : "Search player or team (e.g. Luka, LAL)..."
              }
              className="w-full pl-9 pr-8 py-2 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 text-caption font-medium text-text-primary placeholder:text-text-muted focus:border-accent/30 focus:bg-surface-1 focus:ring-2 focus:ring-accent/50 transition-all outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label={isEs ? "Limpiar búsqueda" : "Clear search"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-text-muted hover:text-text-secondary hover:bg-surface-3 transition-colors cursor-pointer"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Sort Selector & View Mode Switcher */}
          <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Icon name="filters" className="h-3.5 w-3.5 text-text-muted shrink-0" />
              <label htmlFor="props-sort-select" className="text-caption font-semibold text-text-secondary shrink-0">
                {isEs ? "Ordenar:" : "Sort:"}
              </label>
              <select
                id="props-sort-select"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                aria-label={isEs ? "Ordenar resultados" : "Sort results"}
                className="px-3 py-1.5 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 text-caption font-bold text-text-primary outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                <option value="EV_DESC">
                  {isEs ? "Mayor EV del modelo (sin validar)" : "Highest model EV (unvalidated)"}
                </option>
                <option value="EDGE_DESC">
                  {isEs ? "Mayor ventaja del modelo (sin validar)" : "Highest model edge (unvalidated)"}
                </option>
                <option value="LINE_DESC">
                  {isEs ? "Línea más alta" : "Highest Line"}
                </option>
              </select>
            </div>

            {/* Grid / Table Toggle */}
            <div
              role="group"
              aria-label={isEs ? "Modo de visualización" : "View mode"}
              className="inline-flex items-center rounded-[var(--radius-lg)] border border-border-subtle bg-surface-2 p-0.5"
            >
              <button
                type="button"
                onClick={() => onViewModeChange("cards")}
                aria-label={isEs ? "Vista de tarjetas" : "Cards view"}
                aria-pressed={viewMode === "cards"}
                className={`rounded-[var(--radius-md)] p-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-surface-1 text-text-primary shadow-soft font-bold"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Icon name="viewGrid" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("table")}
                aria-label={isEs ? "Vista de tabla" : "Table view"}
                aria-pressed={viewMode === "table"}
                className={`rounded-[var(--radius-md)] p-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer ${
                  viewMode === "table"
                    ? "bg-surface-1 text-text-primary shadow-soft font-bold"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Icon name="viewList" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
