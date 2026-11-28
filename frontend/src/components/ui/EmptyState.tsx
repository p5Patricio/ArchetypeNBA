import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/registry";

export function EmptyState({
  title,
  description,
  icon = "analytics",
  action,
}: {
  title: string;
  description?: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center px-6 py-8 text-center" role="status">
      <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-surface-3 text-text-muted">
        <Icon name={icon} size={21} />
      </span>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-xs leading-5 text-text-secondary">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
