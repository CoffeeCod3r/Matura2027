export type MasteryLevel = "none" | "low" | "medium" | "high";

/** Progi: <50% czerwony, 50–79% żółty, ≥80% zielony; brak odpowiedzi = szary. */
export const MASTERY_THRESHOLDS = { medium: 50, high: 80 } as const;

export function masteryLevel(pct: number | null | undefined): MasteryLevel {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return "none";
  if (pct >= MASTERY_THRESHOLDS.high) return "high";
  if (pct >= MASTERY_THRESHOLDS.medium) return "medium";
  return "low";
}

export const MASTERY_META: Record<MasteryLevel, { label: string; dot: string }> = {
  none: { label: "Brak danych", dot: "bg-zinc-500" },
  low: { label: "Do poprawy", dot: "bg-red-500" },
  medium: { label: "W trakcie", dot: "bg-yellow-500" },
  high: { label: "Opanowane", dot: "bg-green-500" },
};
