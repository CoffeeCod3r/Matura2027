import {
  ClosedMultiResponseSchema,
  ClosedSingleResponseSchema,
  MatchingResponseSchema,
  OpenShortResponseSchema,
  TrueFalseResponseSchema,
  type TaskPayload,
} from "../schemas";
import {
  gradeClosedMulti,
  gradeClosedSingle,
  gradeMatching,
  gradeTrueFalse,
} from "./closed";
import { gradeOpenShort } from "./open-short";
import type { GradeResult } from "./types";

export * from "./types";
export * from "./self-grade";
export { parseNumber, normalizeText } from "./open-short";

/**
 * Czysta funkcja oceniania. Zadania zamknięte i krótkie otwarte dostają punkty
 * automatycznie; pozostałe (otwarte długie, wypracowanie, kod, SQL) zwracają
 * `{ kind: "self" }` — punkty przyznaje użytkownik wg schematu (`buildSelfGradeScheme`).
 * Odpowiedź niezgodna ze schematem traktujemy jak brak odpowiedzi.
 */
export function gradeTask(
  payload: TaskPayload,
  response: unknown,
  maxPoints: number,
): GradeResult {
  switch (payload.type) {
    case "closed_single":
      return gradeClosedSingle(
        payload.answerKey,
        ClosedSingleResponseSchema.safeParse(response).data ?? null,
        maxPoints,
      );
    case "closed_multi":
      return gradeClosedMulti(
        payload.answerKey,
        ClosedMultiResponseSchema.safeParse(response).data ?? null,
        maxPoints,
      );
    case "true_false":
      return gradeTrueFalse(
        payload.answerKey,
        TrueFalseResponseSchema.safeParse(response).data ?? null,
        maxPoints,
      );
    case "matching":
      return gradeMatching(
        payload.answerKey,
        MatchingResponseSchema.safeParse(response).data ?? null,
        maxPoints,
      );
    case "open_short":
      return gradeOpenShort(
        payload.content,
        payload.answerKey,
        OpenShortResponseSchema.safeParse(response).data ?? null,
        maxPoints,
      );
    case "open_long":
    case "essay":
    case "code":
    case "sql":
      return { kind: "self", maxPoints };
  }
}

/** Czy odpowiedź należy dopisać do zeszytu błędów (nie w pełni poprawna). */
export function isMistake(points: number, maxPoints: number): boolean {
  return points < maxPoints;
}
