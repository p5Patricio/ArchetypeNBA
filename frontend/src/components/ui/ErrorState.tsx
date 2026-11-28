import type { ReactNode } from "react";
import { Icon } from "@/components/icons/registry";

export function ErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-36 items-start gap-3 rounded-xl border border-danger/30 bg-danger/5 p-4" role="alert">
      <span className="mt-0.5 text-danger"><Icon name="statusWarn" size={19} /></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-text-secondary">{description}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
