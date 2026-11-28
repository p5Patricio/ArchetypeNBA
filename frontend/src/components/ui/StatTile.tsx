import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/registry";
import { cn } from "@/lib/utils";

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: IconName;
  detail?: string;
  href?: string;
  trend?: { value: string; tone: "positive" | "negative" | "neutral" };
  className?: string;
}

export function StatTile({ label, value, icon, detail, href, trend, className }: StatTileProps) {
  const content = (
    <div className={cn("clean-card rounded-[var(--radius-card)] p-5 transition-[border,transform] duration-200 hover:-translate-y-0.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-text-muted">{label}</p>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-text-primary tabular-nums">{value}</div>
        </div>
        {icon ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">
            <Icon name={icon} size={19} />
          </span>
        ) : null}
      </div>
      {(detail || trend) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {trend ? (
            <span
              className={cn(
                "font-semibold tabular-nums",
                trend.tone === "positive" && "text-success",
                trend.tone === "negative" && "text-danger",
                trend.tone === "neutral" && "text-text-secondary",
              )}
            >
              {trend.value}
            </span>
          ) : null}
          {detail ? <span className="text-text-muted">{detail}</span> : null}
        </div>
      )}
    </div>
  );

  return href ? <Link href={href} className="block rounded-[var(--radius-card)]">{content}</Link> : content;
}
