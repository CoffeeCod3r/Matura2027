import { z } from "zod";
import type { TaskPayload } from "../schemas";
import { round2 } from "./types";

export type SelfGradeScheme =
  | {
      kind: "checklist";
      maxPoints: number;
      items: { id: string; label: string; points: number }[];
    }
  | {
      kind: "levels";
      maxPoints: number;
      criteria: {
        id: string;
        name: string;
        maxPoints: number;
        levels: { points: number; description: string }[];
      }[];
    }
  | { kind: "free"; maxPoints: number; options: number[] };

export const SelfGradeSelectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("checklist"), checked: z.array(z.string()) }),
  z.object({ kind: z.literal("levels"), values: z.record(z.string(), z.number()) }),
  z.object({ kind: z.literal("free"), points: z.number() }),
]);
export type SelfGradeSelection = z.infer<typeof SelfGradeSelectionSchema>;

export class SelfGradeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SelfGradeError";
  }
}

/** 0, 1, 2… dla zadań o całkowitej punktacji, w przeciwnym razie co 0,5. */
export function freePointOptions(maxPoints: number): number[] {
  const step = Number.isInteger(maxPoints) ? 1 : 0.5;
  const options: number[] = [];
  for (let p = 0; p < maxPoints; p += step) options.push(round2(p));
  options.push(maxPoints);
  return options;
}

/**
 * Schemat samooceny dla typu zadania; null = zadanie oceniane automatycznie
 * (zamknięte) i nie podlega samoocenie.
 */
export function buildSelfGradeScheme(
  payload: TaskPayload,
  maxPoints: number,
): SelfGradeScheme | null {
  switch (payload.type) {
    case "open_long":
      return {
        kind: "checklist",
        maxPoints,
        items: payload.answerKey.rubric.map((r, i) => ({
          id: String(i),
          label: r.criterion,
          points: r.points,
        })),
      };
    case "essay":
      return {
        kind: "levels",
        maxPoints,
        criteria: payload.answerKey.criteria.map((c) => ({
          id: c.id,
          name: c.name,
          maxPoints: c.maxPoints,
          levels: [...c.descriptors].sort((a, b) => b.points - a.points),
        })),
      };
    case "code": {
      const tests = payload.answerKey.tests;
      return {
        kind: "checklist",
        maxPoints,
        items: tests.map((t, i) => ({
          id: String(i),
          label: `Test ${i + 1}${t.hidden ? " (ukryty)" : ""}`,
          points: maxPoints / tests.length,
        })),
      };
    }
    case "open_short":
    case "sql":
      return { kind: "free", maxPoints, options: freePointOptions(maxPoints) };
    default:
      return null;
  }
}

/** Przelicza zaznaczenia użytkownika na punkty (0…maxPoints). Rzuca SelfGradeError przy błędnych danych. */
export function scoreSelfGrade(
  scheme: SelfGradeScheme,
  selection: SelfGradeSelection,
): number {
  if (selection.kind !== scheme.kind)
    throw new SelfGradeError("Nieprawidłowy rodzaj oceny");

  let total: number;
  if (scheme.kind === "checklist" && selection.kind === "checklist") {
    const known = new Map(scheme.items.map((i) => [i.id, i.points]));
    const unique = new Set(selection.checked);
    total = 0;
    for (const id of unique) {
      const points = known.get(id);
      if (points === undefined) throw new SelfGradeError(`Nieznana pozycja: ${id}`);
      total += points;
    }
  } else if (scheme.kind === "levels" && selection.kind === "levels") {
    total = 0;
    for (const criterion of scheme.criteria) {
      const value = selection.values[criterion.id] ?? 0;
      const allowed = value === 0 || criterion.levels.some((l) => l.points === value);
      if (!allowed)
        throw new SelfGradeError(
          `Niedozwolona liczba punktów w kryterium „${criterion.name}”`,
        );
      total += value;
    }
  } else if (scheme.kind === "free" && selection.kind === "free") {
    if (!scheme.options.includes(selection.points))
      throw new SelfGradeError("Niedozwolona liczba punktów");
    total = selection.points;
  } else {
    throw new SelfGradeError("Nieprawidłowy rodzaj oceny");
  }

  return round2(Math.min(scheme.maxPoints, Math.max(0, total)));
}
