"use client";

import { Icon, type IconName } from "@/components/icons/registry";
import { usePreferences } from "@/context/PreferencesContext";

/**
 * Shared fallback card for data views: loading, empty, error or unavailable.
 * Copy comes from translations so every route uses the same wording.
 */
export function DataState({
  variant,
  title,
  description,
  onRetry,
}: {
  variant: "loading" | "empty" | "error" | "unavailable";
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  const { t } = usePreferences();
  const icon: IconName =
    variant === "loading" ? "refresh" : variant === "empty" ? "empty" : variant === "error" ? "statusError" : "info";
  const defaultTitle = t(
    variant === "loading"
      ? "page_loading"
      : variant === "empty"
      ? "page_empty_title"
      : variant === "error"
      ? "page_error_title"
      : "page_unavailable_title"
  );
  const defaultDescription =
    variant === "error"
      ? t("page_error_description")
      : variant === "unavailable"
      ? t("page_unavailable_description")
      : undefined;

  return (
    <div
      role="status"
      aria-busy={variant === "loading"}
      className="flex min-h-48 flex-col items-center justify-center rounded-[var(--radius-xl)] border border-border-subtle bg-surface-1 p-8 text-center shadow-soft"
    >
      <Icon
        name={icon}
        size={28}
        className={`mb-3 ${variant === "error" ? "text-danger" : variant === "empty" ? "text-text-muted" : "text-accent"} ${
          variant === "loading" ? "animate-spin" : ""
        }`}
      />
      <p className="text-body font-bold text-text-primary">{title ?? defaultTitle}</p>
      {description ?? defaultDescription ? (
        <p className="mt-1 max-w-md text-caption text-text-secondary">{description ?? defaultDescription}</p>
      ) : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-[var(--radius-md)] border border-border-subtle bg-surface-2 px-4 py-2 text-caption font-bold text-text-primary shadow-soft transition hover:border-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {t("page_retry")}
        </button>
      ) : null}
    </div>
  );
}
