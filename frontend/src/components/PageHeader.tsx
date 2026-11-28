"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/registry";
import { SectionHeader } from "@/components/ui/SectionHeader";

/**
 * Shared page heading: a registry icon plus the standard SectionHeader title
 * and one-line purpose. All copy is supplied by the caller from translations.
 */
export function PageHeader({
  icon,
  title,
  description,
  eyebrow,
  action,
  className,
}: {
  icon: IconName;
  title: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={className ?? "flex min-w-0 items-start gap-3 sm:gap-4"}>
      <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-[var(--radius-md)] border border-border-subtle bg-surface-2 text-accent shadow-soft sm:size-12">
        <Icon name={icon} size={22} />
      </span>
      <SectionHeader eyebrow={eyebrow} title={title} description={description} action={action} />
    </div>
  );
}
