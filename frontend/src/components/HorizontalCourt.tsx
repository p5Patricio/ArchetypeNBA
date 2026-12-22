"use client";

import React, { useId } from "react";
import Image from "next/image";
import { Icon } from "@/components/icons/registry";
import type { LineupSlotDetail } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

interface HorizontalCourtProps {
  team1Slots: (LineupSlotDetail | null)[];
  team2Slots: (LineupSlotDetail | null)[];
  team1Name: string;
  team2Name: string;
  onSlotClick: (teamIndex: 1 | 2, position: string, currentSlot: LineupSlotDetail | null) => void;
  onRemovePlayer: (teamIndex: 1 | 2, position: string) => void;
  language: "es" | "en";
}

// Tactical coordinates on a 940 x 500 court (exact viewBox percentage positioning)
const POSITIONS_T1 = [
  { pos: "PG", labelEs: "Base", labelEn: "Point Guard", x: 34, y: 50 },
  { pos: "SG", labelEs: "Escolta", labelEn: "Shooting Guard", x: 25, y: 16 },
  { pos: "SF", labelEs: "Alero", labelEn: "Small Forward", x: 25, y: 84 },
  { pos: "PF", labelEs: "Ala-Pívot", labelEn: "Power Forward", x: 18, y: 32 },
  { pos: "C", labelEs: "Pívot", labelEn: "Center", x: 11, y: 62 },
];

const POSITIONS_T2 = [
  { pos: "PG", labelEs: "Base", labelEn: "Point Guard", x: 66, y: 50 },
  { pos: "SG", labelEs: "Escolta", labelEn: "Shooting Guard", x: 75, y: 16 },
  { pos: "SF", labelEs: "Alero", labelEn: "Small Forward", x: 75, y: 84 },
  { pos: "PF", labelEs: "Ala-Pívot", labelEn: "Power Forward", x: 82, y: 32 },
  { pos: "C", labelEs: "Pívot", labelEn: "Center", x: 89, y: 62 },
];

export function HorizontalCourt({
  team1Slots,
  team2Slots,
  team1Name,
  team2Name,
  onSlotClick,
  onRemovePlayer,
  language,
}: HorizontalCourtProps) {
  const { t } = usePreferences();
  const svgPrefix = useId();
  const isEs = language === "es";

  const getSlot = (slots: (LineupSlotDetail | null)[], pos: string) => {
    return slots.find((s) => s?.position === pos) || null;
  };

  const courtAriaLabel = t("court_aria_label", { team1: team1Name, team2: team2Name });
  const floorGridId = `${svgPrefix}-floorGrid`;
  const paintT1Id = `${svgPrefix}-paintT1`;
  const paintT2Id = `${svgPrefix}-paintT2`;
  const centerGlowId = `${svgPrefix}-centerGlow`;

  return (
    <div className="relative w-full overflow-hidden rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 shadow-soft">
      {/* Court Top Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-2 px-4 sm:px-6 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <span className="h-3 w-3 rounded-full bg-accent shadow-soft" aria-hidden="true" />
          <span className="font-mono text-caption font-black uppercase tracking-wider text-accent">
            {team1Name} <span className="text-accent font-bold">({t("court_home")})</span>
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-2 font-mono text-caption font-bold text-text-secondary">
          <Icon name="versus" className="h-3.5 w-3.5 text-accent" />
          <span>{t("court_caption")}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-caption font-black uppercase tracking-wider text-info">
            {team2Name} <span className="text-info font-bold">({t("court_away")})</span>
          </span>
          <span className="h-3 w-3 rounded-full bg-info shadow-soft" aria-hidden="true" />
        </div>
      </div>

      {/* SVG Court Background Markings — exact 940x500 (1.88:1) aspect ratio at every viewport */}
      <div className="relative aspect-[940/500] w-full bg-surface-2">
        <svg
          viewBox="0 0 940 500"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={courtAriaLabel}
          className="absolute inset-0 h-full w-full select-none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <title>{courtAriaLabel}</title>
          <defs>
            {/* Subtle court grid pattern using theme tokens */}
            <pattern id={floorGridId} width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border-subtle)" strokeWidth="0.8" />
            </pattern>

            {/* Left Paint (Team 1 accent gradient) */}
            <linearGradient id={paintT1Id} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--accent-strong)" stopOpacity="0.08" />
            </linearGradient>

            {/* Right Paint (Team 2 info gradient) */}
            <linearGradient id={paintT2Id} x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="var(--info)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.08" />
            </linearGradient>

            {/* Center Circle Glow */}
            <linearGradient id={centerGlowId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.15" />
              <stop offset="100%" stopColor="var(--info)" stopOpacity="0.15" />
            </linearGradient>
          </defs>

          {/* Theme-aware Court Base */}
          <rect width="940" height="500" fill="var(--surface-2)" />
          <rect width="940" height="500" fill={`url(#${floorGridId})`} />

          {/* Outer Boundary Line */}
          <rect
            x="20"
            y="20"
            width="900"
            height="460"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="3"
            rx="4"
          />

          {/* Half-Court Line */}
          <line
            x1="470"
            y1="20"
            x2="470"
            y2="480"
            stroke="var(--border-strong)"
            strokeWidth="3"
          />

          {/* Center Circle */}
          <circle
            cx="470"
            cy="250"
            r="60"
            fill={`url(#${centerGlowId})`}
            stroke="var(--border-strong)"
            strokeWidth="2.5"
          />
          {/* Center Circle Dual Colors */}
          <path
            d="M 470,190 A 60,60 0 0,0 470,310"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
          />
          <path
            d="M 470,190 A 60,60 0 0,1 470,310"
            fill="none"
            stroke="var(--info)"
            strokeWidth="3"
          />

          {/* Center Inner Circle */}
          <circle
            cx="470"
            cy="250"
            r="16"
            fill="var(--surface-1)"
            stroke="var(--border-strong)"
            strokeWidth="2"
          />

          {/* LEFT SIDE — TEAM 1 (ACCENT) */}
          <rect
            x="20"
            y="170"
            width="190"
            height="160"
            fill={`url(#${paintT1Id})`}
            stroke="var(--accent)"
            strokeWidth="2.5"
          />
          <path
            d="M 210,190 A 60,60 0 0,1 210,310"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
          />
          <path
            d="M 210,190 A 60,60 0 0,0 210,310"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeDasharray="6,6"
          />
          <path
            d="M 20,50 L 188,50 A 237.5,237.5 0 0,1 188,450 L 20,450"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
          />
          <path
            d="M 60,210 A 40,40 0 0,1 60,290"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
          />
          <line x1="60" y1="220" x2="60" y2="280" stroke="var(--text-primary)" strokeWidth="4" strokeLinecap="round" />
          <line x1="50" y1="250" x2="60" y2="250" stroke="var(--text-muted)" strokeWidth="3" />
          <circle cx="75" cy="250" r="9" fill="none" stroke="var(--accent)" strokeWidth="3" />

          {/* RIGHT SIDE — TEAM 2 (INFO) */}
          <rect
            x="730"
            y="170"
            width="190"
            height="160"
            fill={`url(#${paintT2Id})`}
            stroke="var(--info)"
            strokeWidth="2.5"
          />
          <path
            d="M 730,190 A 60,60 0 0,0 730,310"
            fill="none"
            stroke="var(--info)"
            strokeWidth="2.5"
          />
          <path
            d="M 730,190 A 60,60 0 0,1 730,310"
            fill="none"
            stroke="var(--info)"
            strokeWidth="2.5"
            strokeDasharray="6,6"
          />
          <path
            d="M 920,50 L 752,50 A 237.5,237.5 0 0,0 752,450 L 920,450"
            fill="none"
            stroke="var(--info)"
            strokeWidth="3"
          />
          <path
            d="M 880,210 A 40,40 0 0,0 880,290"
            fill="none"
            stroke="var(--info)"
            strokeWidth="2"
          />
          <line x1="880" y1="220" x2="880" y2="280" stroke="var(--text-primary)" strokeWidth="4" strokeLinecap="round" />
          <line x1="880" y1="250" x2="890" y2="250" stroke="var(--text-muted)" strokeWidth="3" />
          <circle cx="865" cy="250" r="9" fill="none" stroke="var(--info)" strokeWidth="3" />
        </svg>

        {/* INTERACTIVE PLAYER POSITION NODES OVERLAY */}

        {/* TEAM 1 (HOME - ACCENT) NODES */}
        {POSITIONS_T1.map((p) => {
          const slot = getSlot(team1Slots, p.pos);
          return (
            <div
              key={`t1-${p.pos}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 transform transition-transform duration-300 z-10"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {slot ? (
                <div className="group relative flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => onSlotClick(1, p.pos, slot)}
                    aria-label={t("court_edit_slot", {
                      pos: p.pos,
                      team: team1Name,
                      name: slot.player_name,
                    })}
                    className="relative flex h-11 w-11 sm:h-14 sm:w-14 md:h-16 md:w-16 cursor-pointer items-center justify-center rounded-[var(--radius-card)] border-2 bg-surface-1 shadow-soft transition-transform hover:scale-105 active:scale-95 overflow-hidden"
                    style={{ borderColor: slot.archetype_color || "var(--accent)" }}
                  >
                    <Image
                      src={slot.headshot_url}
                      alt={slot.player_name}
                      fill
                      className="object-cover object-top"
                      unoptimized
                    />
                    <span className="absolute top-0.5 left-0.5 rounded-[var(--radius-xs)] bg-accent px-1 text-[11px] leading-tight font-mono font-black tracking-tight text-on-accent shadow-soft">
                      {p.pos}
                    </span>
                    {slot.is_best_season && (
                      <span
                        className="absolute top-0.5 right-0.5 rounded-[var(--radius-xs)] bg-warning p-0.5 text-text-inverse shadow-soft"
                        title={t("court_peak_season")}
                      >
                        <Icon name="star" className="h-3 w-3 fill-current" />
                      </span>
                    )}
                  </button>

                  {/* Player label pill with opaque plate so court lines never cross text */}
                  <div className="mt-1 hidden sm:flex flex-col items-center rounded-[var(--radius-sm)] border border-accent/35 bg-surface-1 px-1.5 py-0.5 shadow-soft">
                    <span className="max-w-[104px] truncate text-caption leading-tight font-black text-text-primary">
                      {slot.player_name.split(" ").slice(-1)[0]}
                    </span>
                    <span className="text-caption leading-tight font-mono font-bold text-accent">
                      {slot.season_label} • {slot.ppg}p
                    </span>
                  </div>

                  {/* Remove Button with 44x44 touch target */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePlayer(1, p.pos);
                    }}
                    aria-label={t("court_remove_player", { name: slot.player_name, pos: p.pos })}
                    title={t("court_remove_player", { name: slot.player_name, pos: p.pos })}
                    className="absolute -top-3.5 -right-3.5 flex min-h-11 min-w-11 items-center justify-center rounded-full cursor-pointer"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-text-inverse shadow-soft transition hover:opacity-90">
                      <Icon name="close" className="h-3 w-3" />
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSlotClick(1, p.pos, null)}
                  aria-label={t("court_add_slot", { pos: p.pos, team: team1Name })}
                  className="group flex min-h-11 min-w-11 flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed border-accent/40 bg-accent/10 p-1.5 sm:p-2 text-center shadow-soft backdrop-blur-xs transition hover:border-accent hover:bg-surface-1 hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <div className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-[var(--radius-lg)] bg-accent/10 text-accent transition group-hover:bg-accent group-hover:text-on-accent">
                    <Icon name="plus" className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <span className="mt-0.5 text-[11px] font-mono font-black tracking-wide text-accent">
                    {p.pos}
                  </span>
                  <span className="hidden md:block text-caption font-bold text-accent">
                    {isEs ? p.labelEs : p.labelEn}
                  </span>
                </button>
              )}
            </div>
          );
        })}

        {/* TEAM 2 (AWAY - INFO) NODES */}
        {POSITIONS_T2.map((p) => {
          const slot = getSlot(team2Slots, p.pos);
          return (
            <div
              key={`t2-${p.pos}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 transform transition-transform duration-300 z-10"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {slot ? (
                <div className="group relative flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => onSlotClick(2, p.pos, slot)}
                    aria-label={t("court_edit_slot", {
                      pos: p.pos,
                      team: team2Name,
                      name: slot.player_name,
                    })}
                    className="relative flex h-11 w-11 sm:h-14 sm:w-14 md:h-16 md:w-16 cursor-pointer items-center justify-center rounded-[var(--radius-card)] border-2 bg-surface-1 shadow-soft transition-transform hover:scale-105 active:scale-95 overflow-hidden"
                    style={{ borderColor: slot.archetype_color || "var(--info)" }}
                  >
                    <Image
                      src={slot.headshot_url}
                      alt={slot.player_name}
                      fill
                      className="object-cover object-top"
                      unoptimized
                    />
                    <span className="absolute top-0.5 left-0.5 rounded-[var(--radius-xs)] bg-info px-1 text-[11px] leading-tight font-mono font-black tracking-tight text-text-inverse shadow-soft">
                      {p.pos}
                    </span>
                    {slot.is_best_season && (
                      <span
                        className="absolute top-0.5 right-0.5 rounded-[var(--radius-xs)] bg-warning p-0.5 text-text-inverse shadow-soft"
                        title={t("court_peak_season")}
                      >
                        <Icon name="star" className="h-3 w-3 fill-current" />
                      </span>
                    )}
                  </button>

                  {/* Player label pill with opaque plate so court lines never cross text */}
                  <div className="mt-1 hidden sm:flex flex-col items-center rounded-[var(--radius-sm)] border border-info/35 bg-surface-1 px-1.5 py-0.5 shadow-soft">
                    <span className="max-w-[104px] truncate text-caption leading-tight font-black text-text-primary">
                      {slot.player_name.split(" ").slice(-1)[0]}
                    </span>
                    <span className="text-caption leading-tight font-mono font-bold text-info">
                      {slot.season_label} • {slot.ppg}p
                    </span>
                  </div>

                  {/* Remove Button with 44x44 touch target */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePlayer(2, p.pos);
                    }}
                    aria-label={t("court_remove_player", { name: slot.player_name, pos: p.pos })}
                    title={t("court_remove_player", { name: slot.player_name, pos: p.pos })}
                    className="absolute -top-3.5 -right-3.5 flex min-h-11 min-w-11 items-center justify-center rounded-full cursor-pointer"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-text-inverse shadow-soft transition hover:opacity-90">
                      <Icon name="close" className="h-3 w-3" />
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSlotClick(2, p.pos, null)}
                  aria-label={t("court_add_slot", { pos: p.pos, team: team2Name })}
                  className="group flex min-h-11 min-w-11 flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed border-info/40 bg-info/10 p-1.5 sm:p-2 text-center shadow-soft backdrop-blur-xs transition hover:border-info hover:bg-surface-1 hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <div className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-[var(--radius-lg)] bg-info/10 text-info transition group-hover:bg-info group-hover:text-text-inverse">
                    <Icon name="plus" className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <span className="mt-0.5 text-[11px] font-mono font-black tracking-wide text-info">
                    {p.pos}
                  </span>
                  <span className="hidden md:block text-caption font-bold text-info">
                    {isEs ? p.labelEs : p.labelEn}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Screen-reader accessible lineup table alternative */}
      <table className="sr-only-table">
        <caption>{t("court_table_caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("court_table_team")}</th>
            <th scope="col">{t("court_table_pos")}</th>
            <th scope="col">{t("court_table_player")}</th>
          </tr>
        </thead>
        <tbody>
          {POSITIONS_T1.map((p) => {
            const slot = getSlot(team1Slots, p.pos);
            return (
              <tr key={`sr-t1-${p.pos}`}>
                <td>{team1Name}</td>
                <td>{p.pos}</td>
                <td>
                  {slot
                    ? `${slot.player_name} (${slot.season_label}, ${slot.ppg} PPG)`
                    : t("court_table_empty")}
                </td>
              </tr>
            );
          })}
          {POSITIONS_T2.map((p) => {
            const slot = getSlot(team2Slots, p.pos);
            return (
              <tr key={`sr-t2-${p.pos}`}>
                <td>{team2Name}</td>
                <td>{p.pos}</td>
                <td>
                  {slot
                    ? `${slot.player_name} (${slot.season_label}, ${slot.ppg} PPG)`
                    : t("court_table_empty")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
