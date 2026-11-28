"use client";

import React from "react";

export function PropsSkeleton() {
  return (
    <div
      className="space-y-8 animate-pulse"
      role="status"
      aria-label="Cargando proyecciones de props"
    >
      {/* Meta Metrics Cards Skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-4 shadow-soft space-y-2.5"
          >
            <div className="h-3 w-20 bg-surface-3 rounded-[var(--radius-sm)]" />
            <div className="h-5 w-28 bg-surface-3 rounded-[var(--radius-md)]" />
          </div>
        ))}
      </div>

      {/* Filter Bar Skeleton */}
      <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 shadow-soft space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-8 w-24 bg-surface-3 rounded-[var(--radius-lg)] shrink-0" />
            ))}
          </div>
          <div className="h-6 w-36 bg-surface-3 rounded-full" />
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border-subtle">
          <div className="h-8 w-full sm:w-80 bg-surface-3 rounded-[var(--radius-lg)]" />
          <div className="h-8 w-44 bg-surface-3 rounded-[var(--radius-lg)]" />
        </div>
      </div>

      {/* Cards Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 shadow-soft flex flex-col justify-between space-y-4"
          >
            <div className="space-y-4">
              {/* Header: Avatar, Name, Badge, Recommendation */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-[var(--radius-lg)] bg-surface-3 shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-28 bg-surface-3 rounded-[var(--radius-sm)]" />
                    <div className="flex items-center gap-1.5">
                      <div className="h-3 w-10 bg-surface-3 rounded-[var(--radius-sm)]" />
                      <div className="h-3 w-14 bg-surface-3 rounded-[var(--radius-sm)]" />
                    </div>
                  </div>
                </div>
                <div className="h-6 w-24 bg-surface-3 rounded-[var(--radius-lg)]" />
              </div>

              {/* Sportsbook vs Model Matrix */}
              <div className="rounded-[var(--radius-lg)] bg-surface-2 border border-border-subtle p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                  <div className="space-y-1">
                    <div className="h-2.5 w-16 bg-surface-3 rounded-[var(--radius-xs)]" />
                    <div className="h-4 w-24 bg-surface-3 rounded-[var(--radius-xs)]" />
                  </div>
                  <div className="space-y-1 text-right">
                    <div className="h-2.5 w-16 bg-surface-3 rounded-[var(--radius-xs)] ml-auto" />
                    <div className="h-4 w-12 bg-surface-3 rounded-[var(--radius-xs)] ml-auto" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[1, 2, 3].map((col) => (
                    <div key={col} className="space-y-1 text-center">
                      <div className="h-2.5 w-12 bg-surface-3 rounded-[var(--radius-xs)] mx-auto" />
                      <div className="h-4 w-10 bg-surface-3 rounded-[var(--radius-xs)] mx-auto" />
                    </div>
                  ))}
                </div>

                <div className="space-y-1 pt-1">
                  <div className="h-2 w-full bg-surface-3 rounded-full" />
                </div>
              </div>

              {/* Edge & EV Pills */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-14 rounded-[var(--radius-lg)] bg-surface-2 p-2.5" />
                <div className="h-14 rounded-[var(--radius-lg)] bg-surface-2 p-2.5" />
              </div>

              {/* Monte Carlo Range */}
              <div className="h-4 w-full bg-surface-2 rounded-[var(--radius-xs)]" />

              {/* AI Context Box */}
              <div className="pt-2 border-t border-border-subtle">
                <div className="h-16 rounded-[var(--radius-lg)] bg-surface-2 p-3" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Cargando proyecciones de props...</span>
    </div>
  );
}
