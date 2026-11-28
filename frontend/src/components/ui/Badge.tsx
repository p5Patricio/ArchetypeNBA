import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "error" | "unavailable";

const tones: Record<StatusTone, string> = {
  ok: "border-success/35 bg-success/10 text-success",
  warn: "border-warning/35 bg-warning/10 text-warning",
  error: "border-danger/35 bg-danger/10 text-danger",
  unavailable: "border-border-strong bg-surface-3 text-text-secondary",
};

export function Badge({
  tone = "unavailable",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold", tones[tone], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

export const StatusPill = Badge;
