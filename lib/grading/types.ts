/** Oznaczenie pojedynczej pozycji po ocenie (do podświetlenia w UI). */
export type ItemMark = "correct" | "incorrect" | "missed";

export type Outcome = "correct" | "partial" | "incorrect";

/** Zadanie ocenione automatycznie. */
export type AutoGrade = {
  kind: "auto";
  points: number;
  maxPoints: number;
  outcome: Outcome;
  /** Oznaczenia wg identyfikatorów opcji / stwierdzeń / lewych elementów dopasowania. */
  marks: Record<string, ItemMark>;
};

/** Zadanie wymagające samooceny (klucz + schemat punktowania pokazuje UI). */
export type PendingGrade = { kind: "self"; maxPoints: number };

export type GradeResult = AutoGrade | PendingGrade;

/** Zaokrąglenie do 2 miejsc — punkty są przechowywane jako numeric(6,2). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function outcomeFor(points: number, maxPoints: number): Outcome {
  if (points >= maxPoints) return "correct";
  return points > 0 ? "partial" : "incorrect";
}
