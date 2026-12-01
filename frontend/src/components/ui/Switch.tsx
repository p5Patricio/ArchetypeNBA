"use client";

import { useId, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import SquishSwitch from "@/components/reactbits/SquishSwitch";

export type SwitchSize = "sm" | "md";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Describes the control because the native button carries no visible text. */
  "aria-label": string;
  labelLeft?: ReactNode;
  labelRight?: ReactNode;
  size?: SwitchSize;
  disabled?: boolean;
  className?: string;
}

const SIZES: Record<SwitchSize, { width: number; height: number; radius: number; gap: string; label: string }> = {
  sm: { width: 46, height: 26, radius: 13, gap: "gap-1.5", label: "text-[11px]" },
  md: { width: 60, height: 32, radius: 16, gap: "gap-2", label: "text-xs" },
};

/** Token-themed wrapper around SquishSwitch for every binary control. */
export function Switch({
  checked,
  onCheckedChange,
  "aria-label": ariaLabel,
  labelLeft,
  labelRight,
  size = "md",
  disabled = false,
  className = "",
}: SwitchProps) {
  const id = useId();
  const reduce = useReducedMotion();
  const config = SIZES[size];

  const labelClass = (active: boolean) =>
    `inline-flex items-center whitespace-nowrap font-bold transition-colors duration-fast motion-reduce:transition-none ${config.label} ${
      active ? "text-text-primary" : "text-text-muted"
    } ${disabled ? "opacity-50" : ""}`;

  return (
    <span className={`inline-flex items-center ${config.gap} ${className}`}>
      {labelLeft !== undefined ? <span aria-hidden="true" className={labelClass(!checked)}>{labelLeft}</span> : null}
      <SquishSwitch
        id={id}
        checked={checked}
        onChange={onCheckedChange}
        disabled={disabled}
        ariaLabel={ariaLabel}
        width={config.width}
        height={config.height}
        radius={config.radius}
        trackColor="var(--surface-3)"
        trackOnColor="var(--accent)"
        thumbColor="var(--surface-1)"
        thumbOnColor="var(--text-inverse)"
        speed={reduce ? 0 : 50}
        stretch={reduce ? 0 : 30}
        hoverScale={reduce ? 1 : 1.02}
        colorDuration={reduce ? 1 : 180}
        className="[&>button]:focus-visible:ring-2 [&>button]:focus-visible:ring-[color:var(--focus-ring)] [&>button]:focus-visible:ring-offset-2 [&>button]:focus-visible:ring-offset-[var(--surface-1)]"
      />
      {labelRight !== undefined ? <span aria-hidden="true" className={labelClass(checked)}>{labelRight}</span> : null}
    </span>
  );
}
