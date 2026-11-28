"use client";

import React from "react";
import Link from "next/link";
import { type HistoricalMatchItem } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { PlayerAvatar } from "./PlayerAvatar";
import { Icon } from "@/components/icons/registry";

interface HistoricalCompsProps {
  matches: HistoricalMatchItem[];
  playerName?: string;
  className?: string;
}

export function HistoricalComps({
  matches = [],
  playerName = "Jugador",
  className = "",
}: HistoricalCompsProps) {
  const { language } = usePreferences();

  if (matches.length === 0) return null;

  return (
    <div className={`rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-5 ${className}`}>
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-[var(--radius-lg)] bg-accent/10 border border-accent/30 text-accent">
              <Icon name="sparkle" className="h-4 w-4" />
            </span>
            <h3 className="text-body font-extrabold tracking-tight text-text-primary">
              {language === "es"
                ? "Similitudes Históricas Multitemporada (Cosine Engine)"
                : "Historical Multi-Season Comps (Cosine Engine)"}
            </h3>
          </div>
          <p className="text-caption font-medium text-text-secondary mt-1">
            {language === "es"
              ? `Comparación vectorial multidimensional frente a 23 temporadas de la NBA en PostgreSQL.`
              : `Vectorial multi-dimensional comparison against 23 seasons of NBA history in PostgreSQL.`}
          </p>
        </div>

        <span className="self-start sm:self-auto rounded-full border border-border-subtle bg-surface-2 px-3 py-1 text-caption font-mono font-bold text-text-secondary">
          {matches.length} {language === "es" ? "arquetipos cercanos" : "closest matches"}
        </span>
      </div>

      {/* Matches Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {matches.map((item, idx) => {
          const simPercent = Math.round(item.similarity_score * 100);

          return (
            <Link
              key={idx}
              href={`/player/${encodeURIComponent(item.player_name)}`}
              className="group rounded-[var(--radius-card)] border border-border-subtle bg-surface-2 p-4 shadow-soft hover:border-accent/30 hover:bg-accent/10 hover:shadow-soft transition-all flex flex-col justify-between space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <PlayerAvatar
                    playerName={item.player_name}
                    headshotUrl={item.headshot_url}
                    size={46}
                    className="border border-border-subtle shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-[var(--radius-xs)] bg-surface-3 px-1.5 py-0.2 font-mono text-[10px] font-bold text-text-primary">
                        {item.season_label}
                      </span>
                      {item.is_hall_of_fame && (
                        <span className="flex items-center gap-0.5 rounded-full border border-warning/30 bg-warning/10 px-1.5 py-0.2 text-[9px] font-bold text-warning">
                          <Icon name="champion" className="h-2.5 w-2.5 text-warning" />
                          HOF
                        </span>
                      )}
                    </div>
                    <h4 className="text-body font-black text-text-primary group-hover:text-accent transition truncate mt-0.5">
                      {item.player_name}
                    </h4>
                    <p className="text-[11px] font-semibold text-info truncate">
                      {item.role_name}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-body font-black text-accent">
                    {simPercent}%
                  </div>
                  <span className="text-[10px] uppercase font-bold text-text-muted">
                    {language === "es" ? "Match" : "Match"}
                  </span>
                </div>
              </div>

              {/* Stat Line */}
              <div className="grid grid-cols-4 gap-1 text-center text-caption border-t border-border-subtle pt-2 font-mono">
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted">PTS</span>
                  <div className="font-bold text-text-primary">{item.ppg.toFixed(1)}</div>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted">REB</span>
                  <div className="font-bold text-text-primary">{item.rpg.toFixed(1)}</div>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted">AST</span>
                  <div className="font-bold text-text-primary">{item.apg.toFixed(1)}</div>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted">3PM</span>
                  <div className="font-bold text-accent">{item.fg3m.toFixed(1)}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-bold text-text-secondary group-hover:text-accent transition pt-1">
                <span>{language === "es" ? "Ver Perfil Histórico" : "View Historical Profile"}</span>
                <Icon name="arrowRight" className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
