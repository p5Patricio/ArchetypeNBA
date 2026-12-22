"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { CommandPalette } from "@/components/CommandPalette";
import { GalaxyMap } from "@/components/GalaxyMap";
import { getGalaxyMap, type GalaxyPlayerPoint } from "@/lib/api";
import { usePreferences } from "@/context/PreferencesContext";
import { Icon } from "@/components/icons/registry";

import { PageHeader } from "@/components/PageHeader";
import { DataState } from "@/components/DataState";
export default function GalaxyPage() {
  const { language, seasonId, seasonLabel, t } = usePreferences();
  const [players, setPlayers] = useState<GalaxyPlayerPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);
  const [isCommandOpen, setIsCommandOpen] = useState<boolean>(false);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setRetryToken((prev) => prev + 1);
  };

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    async function loadGalaxy(activeSeasonId: number) {
      setLoading(true);
      setError(null);
      try {
        const data = await getGalaxyMap(activeSeasonId);
        if (!cancelled) setPlayers(data);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t("page_error_description"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadGalaxy(seasonId);
    return () => {
      cancelled = true;
    };
  }, [seasonId, retryToken, t]);

  return (
    <div className="min-h-screen bg-surface-1 text-text-primary selection:bg-accent/10 selection:text-accent">
      
      {/* Navigation */}
      <Navbar onOpenSearch={() => setIsCommandOpen(true)} />

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        seasonId={seasonId}
      />

      <div className="">
        {/* Main Container (Wide Desktop Canvas) */}
        <main className="mx-auto max-w-[1700px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          <PageHeader icon="galaxy" title={t("page_galaxy_title")} description={t("page_galaxy_subtitle")} />
        
        {/* Galaxy Map Component */}
        {loading ? (
          <DataState variant="loading" />
        ) : error ? (
          <DataState variant="error" description={error} onRetry={handleRetry} />
        ) : players.length === 0 ? (
          <DataState variant="empty" />
        ) : (
          <GalaxyMap
            players={players}
            seasonLabel={seasonLabel}
          />
        )}

        {/* Scientific Methodology Explanatory Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          
          <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-2.5">
            <div className="p-2 rounded-[var(--radius-lg)] bg-accent/10 border border-accent/30 text-accent w-fit">
              <Icon name="sparkle" className="h-4 w-4" />
            </div>
            <h3 className="text-body font-extrabold text-text-primary">
              {language === "es" ? "¿Cómo funciona el Mapa Galaxia?" : "How does the Galaxy Map work?"}
            </h3>
            <p className="text-caption text-text-secondary leading-relaxed font-medium">
              {language === "es"
                ? "Utiliza reducción dimensional PCA/UMAP para proyectar el espacio vectorial de 15 métricas de ritmo y volumen a un plano 2D sin perder la relación de proximidad táctica."
                : "It applies PCA/UMAP dimensionality reduction to project the 15-dimensional skill space onto a 2D plane while preserving tactical proximity relationships."}
            </p>
          </div>

          <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-2.5">
            <div className="p-2 rounded-[var(--radius-lg)] bg-success/10 border border-success/30 text-success w-fit">
              <Icon name="energy" className="h-4 w-4" />
            </div>
            <h3 className="text-body font-extrabold text-text-primary">
              {language === "es" ? "Clustering Blando (GMM Probabilístico)" : "Soft Clustering (Probabilistic GMM)"}
            </h3>
            <p className="text-caption text-text-secondary leading-relaxed font-medium">
              {language === "es"
                ? "Ningún jugador moderno pertenece al 100% a un único rol. El sistema calcula afinidades porcentuales continuas en los 7 arquetipos tácticos de la NBA."
                : "No modern player fits 100% into a single rigid role. The system calculates continuous percentage affinities across all 7 NBA tactical archetypes."}
            </p>
          </div>

          <div className="rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-6 shadow-soft space-y-2.5">
            <div className="p-2 rounded-[var(--radius-lg)] bg-accent/10 border border-accent/30 text-accent w-fit">
              <Icon name="goal" className="h-4 w-4" />
            </div>
            <h3 className="text-body font-extrabold text-text-primary">
              {language === "es" ? "Filtrado por Arquetipo & Búsqueda" : "Archetype Filtering & Search"}
            </h3>
            <p className="text-caption text-text-secondary leading-relaxed font-medium">
              {language === "es"
                ? "Permite aislar constelaciones de roles específicos (ej. Francotiradores 3&D vs Protectores de Aro) y buscar a cualquier estrella con resaltado de anillo orbital."
                : "Isolate specific role constellations (e.g. 3&D Snipers vs Rim Protectors) and search any star with animated orbital highlight rings."}
            </p>
          </div>

        </section>

        </main>
      </div>

    </div>
  );
}
