"use client";

import { useEffect, useId, useState } from "react";
import { getSeasons, type SeasonItem } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";

interface SeasonSelectProps {
  value?: number | null;
  onChange: (seasonId: number, seasonLabel?: string) => void;
  className?: string;
}

export function SeasonSelect({ value, onChange, className = "" }: SeasonSelectProps) {
  const { t } = usePreferences();
  const selectId = useId();
  const [seasons, setSeasons] = useState<SeasonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let mounted = true;
    getSeasons()
      .then((data) => {
        if (mounted && data && data.length > 0) {
          setSeasons(data);
          const active = data.find((s) => s.is_active) || data[0];
          // If value is not yet set or not in list, select active or first
          if (!value || !data.some((s) => s.id === value)) {
            onChange(active.id, active.season_label);
          }
        }
      })
      .catch((err) => {
        console.error("Error loading seasons:", err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedSeason = seasons.find((s) => s.id === value);
  const fullTitle = selectedSeason
    ? `${selectedSeason.season_label} (${t("season_players_count", { count: selectedSeason.players_count })})`
    : t("season_select_label");

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <label
        htmlFor={selectId}
        className="sr-only sm:not-sr-only text-caption font-semibold uppercase tracking-wider text-text-muted"
      >
        {t("season_select_label")}:
      </label>
      <select
        id={selectId}
        aria-label={t("season_select_label")}
        title={fullTitle}
        value={value ?? ""}
        onChange={(e) => {
          const sId = Number(e.target.value);
          const item = seasons.find((s) => s.id === sId);
          onChange(sId, item?.season_label);
        }}
        disabled={loading || seasons.length === 0}
        className="min-h-11 rounded-[var(--radius-md)] border border-info/30 bg-surface-3 px-3 py-1.5 text-base sm:text-body font-medium text-info shadow-inner transition hover:border-info/50 focus:border-info/50 disabled:opacity-50"
      >
        {loading ? (
          <option value="">{t("season_loading")}</option>
        ) : seasons.length === 0 ? (
          <option value="">{t("season_empty")}</option>
        ) : (
          seasons.map((s) => (
            <option key={`${s.id}-${s.season_label}`} value={s.id} className="bg-surface-3 text-text-primary">
              {isCompact
                ? s.season_label
                : `${s.season_label} (${t("season_players_count", { count: s.players_count })})`}
            </option>
          ))
        )}
      </select>
    </div>
  );
}
