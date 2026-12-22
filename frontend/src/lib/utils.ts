import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Returns theme-safe text color token classes that guarantee readable contrast
 * on an arbitrary server-provided hex background color in both dark and light themes.
 */
export function contrastTextClassForBg(hexColor?: string | null): string {
  if (!hexColor) return "dark:text-text-inverse text-text-primary";
  const raw = hexColor.trim().replace(/^#/, "");
  const expanded =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return "dark:text-text-inverse text-text-primary";
  }
  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  // Light background -> dark ink in both themes; dark background -> light ink in both themes.
  return luminance > 0.179
    ? "dark:text-text-inverse text-text-primary"
    : "dark:text-text-primary text-text-inverse";
}
