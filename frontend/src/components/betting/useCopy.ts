"use client";

import { usePreferences } from "@/context/PreferencesContext";
import { bettingCopy } from "@/lib/betting/copy";

/** Words of the bet tracking pages in the active language. */
export function useCopy() {
  const { language } = usePreferences();
  return { c: bettingCopy[language], lang: language };
}
