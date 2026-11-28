import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/registry";
import { cn } from "@/lib/utils";

export interface CardProps {
  title: string;
  icon?: IconName;
  action?: { href: string; label: string };
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function Card({ title, icon, action, children, className, contentClassName }: CardProps) {
  return (
    <section className={cn("clean-card rounded-card rounded-[var(--radius-card)]", className)} aria-label={title}>
      <header className="flex items-center justify-between gap-4 border-b border-border-subtle px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon ? (
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-accent">
              <Icon name={icon} size={18} />
            </span>
          ) : null}
          <h2 className="truncate text-sm font-semibold tracking-tight text-text-primary">{title}</h2>
        </div>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 rounded-md text-xs font-medium text-text-secondary transition-colors hover:text-accent"
          >
            {action.label}
          </Link>
        ) : null}
      </header>
      <div className={cn("p-5", contentClassName)}>{children}</div>
    </section>
  );
}
