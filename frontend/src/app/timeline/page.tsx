"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons/registry";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { usePreferences } from "@/context/PreferencesContext";
import { getTimeline, type TimelineEra, type TimelineEvent, type TimelineResponse } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";

export default function TimelinePage() {
  const { t, language } = usePreferences();
  const searchId = useId();
  const modalTitleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const [timelineData, setTimelineData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEra, setSelectedEra] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeModalEvent, setActiveModalEvent] = useState<TimelineEvent | null>(null);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  const openEventModal = (evt: TimelineEvent) => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setActiveModalEvent(evt);
  };

  const closeEventModal = useCallback(() => {
    setActiveModalEvent(null);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && typeof opener.focus === "function") {
      requestAnimationFrame(() => opener.focus());
    }
  }, []);

  // Move focus into event modal on open, trap Tab, close on Escape
  useEffect(() => {
    if (!activeModalEvent) return;
    requestAnimationFrame(() => closeBtnRef.current?.focus());

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeEventModal();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeModalEvent, closeEventModal]);

  useEffect(() => {
    getTimeline()
      .then((data) => {
        setTimelineData(data);
        setError(null);
      })
      .catch((err) => {
        console.error("Failed to load timeline:", err);
        setError(err.message || "Failed to load timeline data");
      })
      .finally(() => setLoading(false));
  }, []);

  // Filter events locally for speed
  const filteredEvents = useMemo(() => {
    if (!timelineData) return [];
    let list = timelineData.events;

    if (selectedEra !== "all") {
      list = list.filter((e) => e.era_id === selectedEra);
    }

    if (selectedCategory !== "all") {
      list = list.filter((e) => e.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((e) => {
        const title = (language === "es" ? e.title_es : e.title_en).toLowerCase();
        const headline = (language === "es" ? e.headline_es : e.headline_en).toLowerCase();
        const desc = (language === "es" ? e.description_es : e.description_en).toLowerCase();
        const actors = e.key_actors.some((a) => a.toLowerCase().includes(q));
        const tags = e.tags.some((tg) => tg.toLowerCase().includes(q));
        const year = String(e.year);
        return title.includes(q) || headline.includes(q) || desc.includes(q) || actors || tags || year.includes(q);
      });
    }

    return list;
  }, [timelineData, selectedEra, selectedCategory, searchQuery, language]);

  // Group filtered events by era
  const groupedEventsByEra = useMemo(() => {
    if (!timelineData) return [];
    const erasMap = new Map<string, { era: TimelineEra; events: TimelineEvent[] }>();

    timelineData.eras.forEach((era) => {
      erasMap.set(era.id, { era, events: [] });
    });

    filteredEvents.forEach((evt) => {
      const group = erasMap.get(evt.era_id);
      if (group) {
        group.events.push(evt);
      }
    });

    // Only return eras that have matching events
    return Array.from(erasMap.values()).filter((g) => g.events.length > 0);
  }, [timelineData, filteredEvents]);

  // Icon resolver
  const renderCategoryIcon = (iconType: string, className: string = "h-4 w-4") => {
    switch (iconType) {
      case "flame":
        return <Icon name="hot" className={className} />;
      case "shirt":
        return <Icon name="jersey" className={className} />;
      case "sword":
        return <Icon name="versus" className={className} />;
      case "crown":
        return <Icon name="champion" className={className} />;
      case "scale":
        return <Icon name="fairness" className={className} />;
      case "trophy":
      default:
        return <Icon name="honors" className={className} />;
    }
  };

  // Severity & category badge color mapping
  const getSeverityBadge = (event: TimelineEvent) => {
    if (event.severity === "suspension") {
      return (
        <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/30 bg-danger/10 px-2 py-0.5 text-caption font-black text-danger uppercase tracking-wider">
          <Icon name="statusError" className="h-3.5 w-3.5" />
          {event.media_badge || (language === "es" ? "Suspensión Histórica" : "Historic Suspension")}
        </span>
      );
    }
    if (event.severity === "fine") {
      return (
        <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warning/30 bg-warning/10 px-2 py-0.5 text-caption font-black text-warning uppercase tracking-wider">
          <Icon name="fairness" className="h-3.5 w-3.5" />
          {event.media_badge || (language === "es" ? "Multa Oficial" : "Official Fine")}
        </span>
      );
    }
    if (event.severity === "controversy") {
      return (
        <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-accent/30 bg-accent/10 px-2 py-0.5 text-caption font-black text-accent uppercase tracking-wider">
          <Icon name="hot" className="h-3.5 w-3.5" />
          {event.media_badge || (language === "es" ? "Controversia" : "Controversy")}
        </span>
      );
    }
    if (event.severity === "revolution") {
      return (
        <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-accent/30 bg-accent/10 px-2 py-0.5 text-caption font-black text-accent uppercase tracking-wider">
          <Icon name="sparkle" className="h-3.5 w-3.5" />
          {event.media_badge || (language === "es" ? "Revolución de Reglas" : "Rule Revolution")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-info/30 bg-info/10 px-2 py-0.5 text-caption font-black text-info uppercase tracking-wider">
        <Icon name="honors" className="h-3.5 w-3.5" />
        {event.media_badge || (language === "es" ? "Hito Histórico" : "Historic Feat")}
      </span>
    );
  };

  const getCategoryLabel = (catId: string) => {
    switch (catId) {
      case "scandals_brawls":
        return language === "es" ? "Peleas & Sanciones" : "Brawls & Fines";
      case "culture_rules":
        return language === "es" ? "Cultura & Reglas" : "Culture & Rules";
      case "legendary_games":
        return language === "es" ? "Partidos Míticos" : "Legendary Games";
      case "dynasties":
        return language === "es" ? "Dinastías" : "Dynasties";
      case "milestones":
      default:
        return language === "es" ? "Hazañas & Récords" : "Feats & Records";
    }
  };

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />
      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />

      <main className="">
        {/* HERO SECTION */}
        <section className="relative border-b border-border-subtle bg-gradient-to-b from-info/10 via-surface-2 to-surface-1 py-12 lg:py-16 shadow-soft">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center text-center space-y-4">
              
              {/* Top Historical Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-info/30 bg-surface-1/80 px-4 py-1.5 text-caption font-black tracking-wide text-info shadow-soft">
                <Icon name="timeline" className="h-3.5 w-3.5 text-info animate-pulse" />
                <span>{t("timeline_badge")}</span>
              </div>

              {/* Main Headline */}
              <PageHeader icon="timeline" title={t("page_timeline_title")} description={t("page_timeline_subtitle")} />

              {/* Search Bar */}
              <form
                role="search"
                onSubmit={(e) => e.preventDefault()}
                className="w-full max-w-xl pt-2"
              >
                <label htmlFor={searchId} className="sr-only">
                  {t("timeline_search_aria")}
                </label>
                <div className="relative flex items-center rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-1 p-1.5 shadow-soft transition focus-within:border-[var(--focus-ring)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)]">
                  <Icon name="search" className="ml-3 h-5 w-5 text-info shrink-0" />
                  <input
                    id={searchId}
                    type="search"
                    aria-label={t("timeline_search_aria")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t("timeline_search_placeholder")}
                    className="w-full min-h-11 bg-transparent px-3 py-2 text-base sm:text-body font-medium text-text-primary placeholder:text-text-muted rounded-[var(--radius-md)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label={t("common_clear_search")}
                      className="mr-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-md)] p-2 text-text-muted hover:bg-surface-2 hover:text-text-secondary cursor-pointer"
                    >
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </form>

              {/* Live Count Indicator */}
              <div className="text-caption font-bold text-text-secondary pt-1" role="status" aria-live="polite">
                {t("timeline_events_found", { count: filteredEvents.length })}
              </div>
            </div>
          </div>
        </section>

        {/* CONTROLS BAR: ERAS & CATEGORIES */}
        <section className="sticky top-16 z-20 border-b border-border-subtle bg-surface-1/95 backdrop-blur-md px-4 py-3 sm:px-6 lg:px-8 shadow-soft">
          <div className="mx-auto max-w-7xl space-y-3">
            
            {/* Category Tabs Pill Bar */}
            <div
              role="group"
              aria-label={t("timeline_category_label")}
              className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
            >
              <span className="text-caption font-black uppercase text-text-muted shrink-0 flex items-center gap-1 pl-1">
                <Icon name="filters" className="h-3.5 w-3.5" />
                {t("timeline_category_label")}:
              </span>

              {timelineData?.categories.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-lg)] px-3.5 py-2 text-caption font-extrabold whitespace-nowrap transition shadow-soft cursor-pointer ${
                      isSelected
                        ? "bg-accent text-text-inverse shadow-soft"
                        : "bg-surface-2 text-text-secondary hover:bg-surface-3 hover:text-text-primary"
                    }`}
                  >
                    {isSelected && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                    <span>{language === "es" ? cat.label_es : cat.label_en}</span>
                  </button>
                );
              })}
            </div>

            {/* Eras Scrubber Bar */}
            <div
              role="group"
              aria-label={t("timeline_era_label")}
              className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-t border-border-subtle pt-2"
            >
              <span className="text-caption font-black uppercase text-text-muted shrink-0 flex items-center gap-1 pl-1">
                <Icon name="date" className="h-3.5 w-3.5" />
                {t("timeline_era_label")}:
              </span>

              <button
                type="button"
                aria-pressed={selectedEra === "all"}
                onClick={() => setSelectedEra("all")}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 py-2 text-caption font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedEra === "all"
                    ? "bg-accent text-text-inverse font-black shadow-soft"
                    : "bg-surface-2 text-text-secondary hover:bg-surface-3 hover:text-text-primary"
                }`}
              >
                {selectedEra === "all" && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                <span>{t("timeline_all_eras")}</span>
              </button>

              {timelineData?.eras.map((era) => {
                const isSelected = selectedEra === era.id;
                return (
                  <button
                    key={era.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedEra(era.id)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 py-2 text-caption whitespace-nowrap transition border cursor-pointer ${
                      isSelected
                        ? "bg-accent border-accent text-text-inverse font-black shadow-soft"
                        : "bg-surface-1 border-border-subtle text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    {isSelected && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
                    <span className="font-mono font-bold opacity-85">[{era.year_range}]</span>
                    <span>{language === "es" ? era.name_es.split(":")[0] : era.name_en.split(":")[0]}</span>
                  </button>
                );
              })}
            </div>

          </div>
        </section>

        {/* MAIN TIMELINE VIEW */}
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          {loading && (
            <div className="flex flex-col items-center justify-center py-24 space-y-4">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-info/30 border-t-transparent" />
              <p className="text-body font-bold text-text-secondary">{t("timeline_loading")}</p>
            </div>
          )}

          {error && !loading && (
            <div role="alert" className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/10 p-6 text-center text-danger">
              <p className="font-bold">{t("timeline_error_prefix")} {error}</p>
            </div>
          )}

          {!loading && !error && groupedEventsByEra.length === 0 && (
            <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-12 text-center shadow-soft">
              <Icon name="timeline" className="mx-auto h-12 w-12 text-text-muted mb-3" />
              <h3 className="text-body font-bold text-text-primary">{t("timeline_empty_title")}</h3>
              <p className="text-caption text-text-secondary mt-1">
                {t("timeline_empty_desc")}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setSelectedEra("all");
                  setSearchQuery("");
                }}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-lg)] bg-accent px-4 py-2 text-caption font-bold text-text-inverse shadow-soft cursor-pointer"
              >
                {t("timeline_reset_filters")}
              </button>
            </div>
          )}

          {!loading && !error && groupedEventsByEra.map(({ era, events }) => (
            <div key={era.id} className="mb-16">
              
              {/* Era Header Marker */}
              <div className="sticky top-36 z-10 mb-8 rounded-[var(--radius-card)] border-2 border-border-subtle bg-surface-1/90 backdrop-blur-md p-4 sm:p-5 shadow-soft">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border-subtle pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-4 ring-info/50"
                      style={{ backgroundColor: era.color }}
                    />
                    <h2 className="text-heading sm:text-heading font-black text-text-primary tracking-tight">
                      {language === "es" ? era.name_es : era.name_en}
                    </h2>
                  </div>
                  <span className="inline-block rounded-[var(--radius-md)] bg-surface-2 px-3 py-1 font-mono text-caption font-black text-text-primary self-start sm:self-auto">
                    {era.year_range}
                  </span>
                </div>
                <p className="text-caption sm:text-body text-text-secondary mt-2 font-normal">
                  {language === "es" ? era.summary_es : era.summary_en}
                </p>
              </div>

              {/* Era Events Timeline Spine */}
              <div className="relative pl-6 sm:pl-8 border-l-2 border-border-subtle space-y-8 ml-3 sm:ml-6">
                {events.map((evt) => (
                  <div
                    key={evt.id}
                    className="relative group transition-all"
                  >
                    {/* Node Dot on spine */}
                    <div
                      className="absolute -left-[31px] sm:-left-[39px] top-4.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-border-strong bg-surface-3 text-text-primary shadow-soft group-hover:scale-120 group-hover:bg-info group-hover:text-text-inverse transition"
                    >
                      {renderCategoryIcon(evt.icon_type, "h-3 w-3")}
                    </div>

                    {/* Event Card */}
                    <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-1 p-5 sm:p-6 shadow-soft hover:shadow-soft hover:border-border-subtle transition duration-200">
                      
                      {/* Card Top Metadata */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-body font-black text-info bg-info/10 border border-info/30 px-2.5 py-0.5 rounded-[var(--radius-sm)]">
                            {evt.year}
                          </span>
                          {evt.exact_date && (
                            <span className="text-caption font-bold text-text-secondary">
                              • {evt.exact_date}
                            </span>
                          )}
                          <span className="text-caption font-semibold text-text-muted uppercase tracking-wider">
                            [{getCategoryLabel(evt.category)}]
                          </span>
                        </div>

                        {getSeverityBadge(evt)}
                      </div>

                      {/* Event Banner Image with Headshot Overlay */}
                      {evt.image_url && (
                        <div className="relative mt-3.5 mb-3 h-48 sm:h-56 w-full overflow-hidden rounded-[var(--radius-lg)] border border-border-subtle bg-surface-3 shadow-inner group/img">
                          <img
                            src={evt.image_url}
                            alt={language === "es" ? evt.title_es : evt.title_en}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-90 transition-transform duration-500 ease-out group-hover/img:scale-105 group-hover/img:opacity-100"
                            onError={(e) => {
                              (e.currentTarget.parentElement as HTMLElement).style.display = "none";
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/30 to-transparent" />
                          
                          {/* Caption Badge at bottom-left */}
                          {evt.image_caption && (
                            <div className="absolute bottom-2.5 left-3 right-20 line-clamp-1 text-caption font-medium text-text-primary drop-shadow-soft">
                              {evt.image_caption}
                            </div>
                          )}

                          {/* Protagonist Headshot Cutout overlapping bottom-right */}
                          {evt.player_headshot && (
                            <div className="absolute -bottom-1 right-2 h-20 w-20 sm:h-24 sm:w-24 drop-shadow-raised transition-transform duration-300 group-hover:scale-110">
                              <img
                                src={evt.player_headshot}
                                alt={evt.key_actors[0] || "Player"}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-contain filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = "none";
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Title & Headline */}
                      <div className="mt-2 space-y-1.5">
                        <h3 className="text-body sm:text-heading font-black text-text-primary group-hover:text-info transition">
                          {language === "es" ? evt.title_es : evt.title_en}
                        </h3>
                        <p className="text-caption sm:text-body font-semibold text-info italic">
                          &ldquo;{language === "es" ? evt.headline_es : evt.headline_en}&rdquo;
                        </p>
                      </div>

                      {/* Main Narrative */}
                      <p className="mt-3 text-caption sm:text-body text-text-secondary leading-relaxed font-normal">
                        {language === "es" ? evt.description_es : evt.description_en}
                      </p>

                      {/* Modern Impact / Highlight Box */}
                      <div className="mt-4 rounded-[var(--radius-lg)] border border-warning/30 bg-warning/10 p-3 text-caption">
                        <div className="flex items-center gap-1.5 font-bold text-warning mb-1">
                          <Icon name="info" className="h-3.5 w-3.5 text-warning shrink-0" />
                          <span>{t("timeline_impact_label")}:</span>
                        </div>
                        <p className="text-text-primary leading-snug">
                          {language === "es" ? evt.impact_summary_es : evt.impact_summary_en}
                        </p>
                      </div>

                      {/* Footer: Key Actors, Tags & Expand Action */}
                      <div className="mt-4 pt-3 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        {/* Actors & Tags */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-caption font-bold text-text-muted mr-1">
                            {t("timeline_actors_label")}:
                          </span>
                          {evt.key_actors.map((actor, idx) => (
                            <span
                              key={idx}
                              className="rounded-[var(--radius-sm)] bg-surface-2 px-2 py-0.5 text-caption font-bold text-text-primary"
                            >
                              {actor}
                            </span>
                          ))}
                        </div>

                        {/* Open Modal Button */}
                        <button
                          type="button"
                          onClick={() => openEventModal(evt)}
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-lg)] bg-surface-2 px-3.5 py-2 text-caption font-black text-text-primary hover:bg-surface-3 transition shadow-soft self-end sm:self-auto cursor-pointer"
                        >
                          <Icon name="docs" className="h-3.5 w-3.5 text-info" />
                          <span>{t("timeline_view_details")}</span>
                          <Icon name="chevronRight" className="h-3.5 w-3.5 text-text-muted" />
                        </button>
                      </div>

                    </div>
                  </div>
                ))}
              </div>

            </div>
          ))}
        </section>

        {/* MODAL: FULL EVENT DEEP DIVE */}
        {activeModalEvent && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-surface-3/85 backdrop-blur-xs p-4 sm:p-6 animate-in fade-in duration-150"
            onClick={closeEventModal}
          >
            <div
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 sm:p-8 shadow-raised"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeEventModal}
                aria-label={t("common_close")}
                className="absolute right-4 top-4 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary transition cursor-pointer"
              >
                <Icon name="close" className="h-5 w-5" />
              </button>

              {/* Modal Header */}
              <div className="flex flex-wrap items-center gap-2 mb-3 pr-12">
                <span className="font-mono text-body font-black text-info bg-info/10 border border-info/30 px-3 py-0.5 rounded-[var(--radius-md)]">
                  {activeModalEvent.year}
                </span>
                {activeModalEvent.exact_date && (
                  <span className="text-caption font-bold text-text-secondary">
                    {activeModalEvent.exact_date}
                  </span>
                )}
                {getSeverityBadge(activeModalEvent)}
              </div>

              {/* Modal Hero Image */}
              {activeModalEvent.image_url && (
                <div className="relative mb-5 h-56 sm:h-72 w-full overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-surface-3 shadow-soft group/modalimg">
                  <img
                    src={activeModalEvent.image_url}
                    alt={language === "es" ? activeModalEvent.title_es : activeModalEvent.title_en}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.currentTarget.parentElement as HTMLElement).style.display = "none";
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/30 to-transparent" />
                  
                  {activeModalEvent.image_caption && (
                    <div className="absolute bottom-3 left-4 right-24 text-caption font-semibold text-text-primary drop-shadow-soft">
                      {activeModalEvent.image_caption}
                    </div>
                  )}

                  {activeModalEvent.player_headshot && (
                    <div className="absolute -bottom-2 right-4 h-28 w-28 sm:h-36 sm:w-36 drop-shadow-raised">
                      <img
                        src={activeModalEvent.player_headshot}
                        alt={activeModalEvent.key_actors[0] || "Legend"}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)]"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = "none";
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Modal Title */}
              <h2 id={modalTitleId} className="text-heading sm:text-title font-black text-text-primary leading-snug">
                {language === "es" ? activeModalEvent.title_es : activeModalEvent.title_en}
              </h2>

              <p className="mt-1 text-body font-semibold text-info italic">
                &ldquo;{language === "es" ? activeModalEvent.headline_es : activeModalEvent.headline_en}&rdquo;
              </p>

              {/* Narrative Content */}
              <div className="mt-5 space-y-4 text-body text-text-primary leading-relaxed border-t border-border-subtle pt-4">
                <p>
                  {language === "es" ? activeModalEvent.description_es : activeModalEvent.description_en}
                </p>

                {/* Key Fact / Trivia Callout */}
                {(activeModalEvent.trivia_es || activeModalEvent.trivia_en) && (
                  <div className="rounded-[var(--radius-card)] border border-warning/30 bg-gradient-to-br from-warning/10 to-accent/10 p-4 shadow-soft">
                    <div className="flex items-center gap-2 font-black text-warning text-caption uppercase tracking-wider mb-1">
                      <Icon name="sparkle" className="h-4 w-4 text-warning" />
                      <span>{t("timeline_trivia_label")}</span>
                    </div>
                    <p className="text-caption sm:text-body text-text-primary font-medium italic">
                      &ldquo;{language === "es" ? activeModalEvent.trivia_es : activeModalEvent.trivia_en}&rdquo;
                    </p>
                  </div>
                )}

                {/* Game Impact */}
                <div className="rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-4">
                  <h4 className="font-black text-info text-caption uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <Icon name="fairness" className="h-4 w-4 text-info" />
                    <span>{t("timeline_impact_label")}</span>
                  </h4>
                  <p className="text-caption sm:text-body text-text-primary">
                    {language === "es" ? activeModalEvent.impact_summary_es : activeModalEvent.impact_summary_en}
                  </p>
                </div>

                {/* Protagonists & Tags */}
                <div className="space-y-2 pt-2">
                  <div className="text-caption font-bold text-text-secondary">
                    {t("timeline_actors_label")}:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalEvent.key_actors.map((actor, i) => (
                      <span
                        key={i}
                        className="rounded-[var(--radius-md)] bg-surface-2 border border-border-subtle px-2.5 py-1 text-caption font-bold text-text-primary"
                      >
                        {actor}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-2">
                  {activeModalEvent.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-surface-2 border border-border-subtle px-2.5 py-0.5 text-caption font-medium text-text-secondary"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Close Action */}
              <div className="mt-6 pt-4 border-t border-border-subtle flex justify-end">
                <button
                  type="button"
                  onClick={closeEventModal}
                  className="min-h-11 rounded-[var(--radius-lg)] bg-surface-3 px-5 py-2 text-caption font-black text-text-primary hover:bg-surface-2 transition shadow-soft cursor-pointer"
                >
                  {t("timeline_close_modal")}
                </button>
              </div>

            </div>
          </div>
        )}

      </main>
    </div>
  );
}
