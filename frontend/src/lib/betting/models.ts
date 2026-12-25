import type { ChallengerResponse } from "@/lib/api";

/** What the comparison with the deciding model allows to say, using the margin a decision has to clear. */
export function verdictOf({ paired_n, target_n, log_loss_gain: gain }: Pick<ChallengerResponse, "paired_n" | "target_n" | "log_loss_gain">): "early" | "clear" | "worse" | "open" {
  if (paired_n < target_n) return "early";
  if (gain?.bound_low != null && gain.bound_low > 0) return "clear";
  if (gain?.bound_high != null && gain.bound_high < 0) return "worse";
  return "open";
}

/** The API explains the gate in English (backend `gate_status`); this names the case so the page can say it in either language. */
export function gateKey(text: string): string | null {
  if (text.startsWith("needs ")) return "sample";
  if (text.startsWith("cooldown")) return "cooldown";
  if (text === "gate passed") return "passed";
  if (text.startsWith("retirement")) return "retire";
  if (!text.startsWith("gate not passed")) return null;
  if (text.includes("log-loss")) return "log_loss";
  if (text.includes("margin NLL")) return "margin";
  return text.includes("market") ? "market" : null;
}
