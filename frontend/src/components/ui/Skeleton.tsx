import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      className={cn("block animate-pulse rounded-lg bg-surface-3 motion-reduce:animate-none", className)}
      aria-hidden="true"
    />
  );
}
