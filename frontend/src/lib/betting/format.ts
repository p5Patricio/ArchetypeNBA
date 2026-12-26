import type { Language } from "@/lib/translations";

const LOCALE: Record<Language, string> = { es: "es-MX", en: "en-US" };
const MISSING = "–";

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Signed number with a real minus sign: "+3.0", "−24.9", "0.0". A missing value stays missing. */
export function signed(value: number | null | undefined, digits = 1): string {
  if (!isNumber(value)) return MISSING;
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${value > 0 ? "+" : "−"}${text}`;
}

export function decimal(value: number | null | undefined, digits = 2): string {
  return isNumber(value) ? value.toFixed(digits) : MISSING;
}

/** Probability in 0..1 as a whole percentage. */
export function percent(value: number | null | undefined, digits = 0): string {
  return isNumber(value) ? `${(value * 100).toFixed(digits)}%` : MISSING;
}

/** Signed fraction as percentage: 0.036 -> "+3.6%". */
export function signedPercent(value: number | null | undefined, digits = 1): string {
  return isNumber(value) ? `${signed(value * 100, digits)}%` : MISSING;
}

export function integer(value: number | null | undefined, lang: Language): string {
  return isNumber(value) ? value.toLocaleString(LOCALE[lang]) : MISSING;
}

/** A spread or total line: "+5.5", "−3", "221.5". */
export function line(value: number, withSign: boolean): string {
  const text = String(Math.abs(value));
  if (!withSign || value === 0) return text;
  return `${value > 0 ? "+" : "−"}${text}`;
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  // A bare calendar date must not shift a day through UTC.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local calendar day, "2026-12-25". Empty for an unreadable date. */
export function dayKey(iso: string | Date): string {
  const date = iso instanceof Date ? iso : toDate(iso);
  if (!date) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function clock(iso: string | null | undefined): string {
  const date = toDate(iso);
  if (!date) return MISSING;
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** "23 de diciembre" / "December 23". */
export function longDate(iso: string | null | undefined, lang: Language): string {
  return toDate(iso)?.toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long" }) ?? MISSING;
}

/** "mié 23 dic" / "Wed, Dec 23". */
export function shortDate(iso: string | null | undefined, lang: Language): string {
  const date = toDate(iso);
  if (!date) return MISSING;
  return date.toLocaleDateString(LOCALE[lang], { weekday: "short", day: "numeric", month: "short" }).replace(/\.| de(?= )/g, "");
}

/** "viernes 25 de diciembre" / "Friday, December 25". */
export function weekdayDate(iso: string | null | undefined, lang: Language): string {
  return toDate(iso)?.toLocaleDateString(LOCALE[lang], { weekday: "long", day: "numeric", month: "long" }).replace(",", lang === "es" ? "" : ",") ?? MISSING;
}

/** Time distance in the largest useful unit: "hace 5 min", "in 2 h". */
export function relative(iso: string | null | undefined, lang: Language, now: number = Date.now()): string {
  const date = toDate(iso);
  if (!date) return MISSING;
  const minutes = Math.round((date.getTime() - now) / 60_000);
  const size = Math.abs(minutes);
  const [amount, unit] =
    size < 60 ? [size, "min"] : size < 48 * 60 ? [Math.round(size / 60), "h"] : [Math.round(size / 1440), lang === "es" ? "días" : "days"];
  if (size === 0) return lang === "es" ? "ahora" : "now";
  if (minutes < 0) return lang === "es" ? `hace ${amount} ${unit}` : `${amount} ${unit} ago`;
  return lang === "es" ? `en ${amount} ${unit}` : `in ${amount} ${unit}`;
}

/** American odds as the decimal price used everywhere else: -110 -> 1.909, +150 -> 2.5. */
export function decimalFromAmerican(odds: number): number {
  return odds > 0 ? 1 + odds / 100 : 1 + 100 / Math.abs(odds);
}

const BOOKS: Record<string, string> = {
  pinnacle: "Pinnacle", draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", williamhill: "William Hill",
  williamhill_us: "Caesars", caesars: "Caesars", betrivers: "BetRivers", bovada: "Bovada", espnbet: "ESPN BET", fanatics: "Fanatics", unibet: "Unibet", pointsbet: "PointsBet",
};

/** Display name of a sportsbook. "sgo_bovada" and "Bovada (SportsGameOdds)" name the feed too, which is not the book. */
export function bookName(key: string | null | undefined): string {
  if (!key) return MISSING;
  return BOOKS[key.toLowerCase().replace(/^(sgo|op)_/, "")] ?? key.replace(/ \(.*\)$/, "");
}
