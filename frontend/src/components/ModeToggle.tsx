"use client";

import { usePathname, useRouter } from "next/navigation";
import { usePreferences } from "@/context/PreferencesContext";
import { MODE_THEME, homeForMode, isBettingRoute, type AppMode } from "@/lib/modes";
import { Switch, type SwitchSize } from "@/components/ui/Switch";

interface ModeToggleProps {
  className?: string;
  /** Fill the available width when embedded in a narrow container. */
  fullWidth?: boolean;
  /** Called after a switch, e.g. to close the mobile drawer. */
  onSwitched?: () => void;
  size?: SwitchSize;
}

/**
 * Analysis/Betting switch. Betting is the left label, Analytics the right one;
 * the checked thumb therefore means "analysis" is active.
 */
export function ModeToggle({ className = "", fullWidth = false, onSwitched, size = "sm" }: ModeToggleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { mode, setMode, language, t } = usePreferences();

  const analysisActive = pathname.startsWith("/analytics")
    || (!isBettingRoute(pathname) && mode === "analysis");

  const handleCheckedChange = (checked: boolean) => {
    const next: AppMode = checked ? "analysis" : "betting";
    setMode(next);
    router.push(homeForMode(next));
    onSwitched?.();
  };

  return (
    <Switch
      checked={analysisActive}
      onCheckedChange={handleCheckedChange}
      aria-label={t("mode_switch_label")}
      labelLeft={MODE_THEME.betting.shortLabel[language]}
      labelRight={MODE_THEME.analysis.shortLabel[language]}
      size={size}
      className={`${fullWidth ? "w-full justify-between" : ""} ${className}`}
    />
  );
}
