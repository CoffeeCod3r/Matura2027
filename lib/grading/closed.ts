import type {
  ClosedMultiAnswerKey,
  ClosedMultiResponse,
  ClosedSingleAnswerKey,
  ClosedSingleResponse,
  MatchingAnswerKey,
  MatchingResponse,
  TrueFalseAnswerKey,
  TrueFalseResponse,
} from "../schemas";
import { outcomeFor, round2, type AutoGrade, type ItemMark } from "./types";

function build(
  fraction: number,
  maxPoints: number,
  marks: Record<string, ItemMark>,
): AutoGrade {
  const points = round2(maxPoints * Math.min(1, Math.max(0, fraction)));
  return {
    kind: "auto",
    points,
    maxPoints,
    outcome: outcomeFor(points, maxPoints),
    marks,
  };
}

/** Jedna poprawna opcja: wszystko albo nic. */
export function gradeClosedSingle(
  key: ClosedSingleAnswerKey,
  response: ClosedSingleResponse | null,
  maxPoints: number,
): AutoGrade {
  const selected = response?.selected;
  const marks: Record<string, ItemMark> = { [key.correct]: "missed" };
  if (selected !== undefined)
    marks[selected] = selected === key.correct ? "correct" : "incorrect";
  return build(selected === key.correct ? 1 : 0, maxPoints, marks);
}

/**
 * Wielokrotny wybór — punktacja częściowa:
 * (trafione − błędnie zaznaczone) / liczba poprawnych, nie mniej niż 0.
 * Zaznaczenie wszystkiego nie daje więc więcej niż zaznaczenie poprawnych.
 */
export function gradeClosedMulti(
  key: ClosedMultiAnswerKey,
  response: ClosedMultiResponse | null,
  maxPoints: number,
): AutoGrade {
  const correct = new Set(key.correct);
  const selected = new Set(response?.selected ?? []);
  const marks: Record<string, ItemMark> = {};
  for (const id of correct) marks[id] = "missed";

  let hits = 0;
  let wrong = 0;
  for (const id of selected) {
    if (correct.has(id)) {
      hits += 1;
      marks[id] = "correct";
    } else {
      wrong += 1;
      marks[id] = "incorrect";
    }
  }
  return build((hits - wrong) / correct.size, maxPoints, marks);
}

/**
 * Prawda/fałsz — punktacja częściowa proporcjonalna: każda poprawnie oceniona
 * pozycja daje 1/n punktów. Brak oceny pozycji = błąd.
 */
export function gradeTrueFalse(
  key: TrueFalseAnswerKey,
  response: TrueFalseResponse | null,
  maxPoints: number,
): AutoGrade {
  const given = new Map((response?.verdicts ?? []).map((v) => [v.id, v.value]));
  const marks: Record<string, ItemMark> = {};
  let right = 0;
  for (const { id, value } of key.verdicts) {
    const answer = given.get(id);
    if (answer === value) {
      right += 1;
      marks[id] = "correct";
    } else {
      marks[id] = answer === undefined ? "missed" : "incorrect";
    }
  }
  return build(right / key.verdicts.length, maxPoints, marks);
}

/**
 * Dopasowanie — punktacja częściowa proporcjonalna do poprawnych par; błędne
 * pary nie odejmują punktów. Gdy lewy element ma kilka par, liczy się ostatnia.
 */
export function gradeMatching(
  key: MatchingAnswerKey,
  response: MatchingResponse | null,
  maxPoints: number,
): AutoGrade {
  const given = new Map((response?.pairs ?? []).map((p) => [p.left, p.right]));
  const marks: Record<string, ItemMark> = {};
  let right = 0;
  for (const { left, right: expected } of key.pairs) {
    const answer = given.get(left);
    if (answer === expected) {
      right += 1;
      marks[left] = "correct";
    } else {
      marks[left] = answer === undefined ? "missed" : "incorrect";
    }
  }
  return build(right / key.pairs.length, maxPoints, marks);
}
