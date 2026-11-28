"use client";

import React from "react";
import { Icon } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";

interface DataFreshnessChipProps {
  stale?: boolean;
  age?: string | null;
  date?: string;
  onRefresh: () => void;
  isRefreshing: boolean;
  disabled?: boolean;
  className?: string;
}

export function DataFreshnessChip({
  stale = false,
  age,
  date,
  onRefresh,
  isRefreshing,
  disabled = false,
  className = "",
}: DataFreshnessChipProps) {
  const { language } = usePreferences();
  const isEs = language === "es";

  const formattedAge = age
    ? isEs
      ? `hace ${age}`
      : `${age} ago`
    : isEs
    ? "recién"
    : "just now";

  if (stale) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-[var(--radius-card)] border border-warning/30 bg-warning/10 px-3 py-1.5 text-caption text-warning shadow-soft transition-all ${className}`}
        role="status"
        aria-label={
          isEs
            ? `Datos desactualizados del ${date || "día anterior"}`
            : `Stale data from ${date || "previous slate"}`
        }
      >
        <Icon name="statusWarn" className="h-3.5 w-3.5 text-warning shrink-0" />
        <span className="font-bold">
          {isEs ? "Desactualizado" : "Stale"}
          {date && (
            <span className="font-normal text-warning">
              {" "}
              — {isEs ? "del" : "from"} {date}
            </span>
          )}
        </span>

        <button
          type="button"
          onClick={onRefresh}
          disabled={disabled || isRefreshing}
          aria-label={isEs ? "Actualizar datos ahora" : "Refresh data now"}
          className="ml-1 inline-flex items-center gap-1 rounded-[var(--radius-lg)] bg-warning px-2 py-0.5 text-[11px] font-bold text-text-inverse hover:bg-warning active:scale-95 disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning/50 cursor-pointer"
        >
          <Icon name="refresh"
            className={`h-3 w-3 ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span>{isRefreshing ? (isEs ? "Cargando..." : "Refreshing...") : isEs ? "Actualizar" : "Refresh"}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-1/95 px-3 py-1.5 text-caption text-text-primary shadow-soft transition-all ${className}`}
      role="status"
      aria-label={
        isEs
          ? `Datos actualizados ${formattedAge}`
          : `Data updated ${formattedAge}`
      }
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
      </span>

      <Icon name="clock" className="h-3.5 w-3.5 text-text-muted shrink-0" />
      <span className="font-medium text-text-secondary">
        {isEs ? "Actualizado" : "Updated"}{" "}
        <span className="font-bold text-text-primary tabular-nums">
          {formattedAge}
        </span>
      </span>

      <button
        type="button"
        onClick={onRefresh}
        disabled={disabled || isRefreshing}
        title={isEs ? "Actualizar líneas" : "Refresh lines"}
        aria-label={isEs ? "Actualizar líneas de props" : "Refresh prop lines"}
        className="ml-1 rounded-[var(--radius-md)] p-1 text-text-muted hover:text-accent hover:bg-accent/10 active:scale-95 disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
      >
        <Icon name="refresh"
          className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-accent" : ""}`}
        />
      </button>
    </div>
  );
}
