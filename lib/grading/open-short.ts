import type { OpenShortAnswerKey, OpenShortContent, OpenShortResponse } from "../schemas";
import { outcomeFor, type AutoGrade } from "./types";

const MINUS_LIKE = /[−‒–—]/g;

/** Liczba z polskiego zapisu: "3,5", "−2", "1 000", "1/2". Zwraca null, gdy to nie liczba. */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(MINUS_LIKE, "-").replace(/\s+/g, "").replace(",", ".");
  const fraction = /^([+-]?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : Number(fraction[1]) / denominator;
  }
  return /^[+-]?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
}

export function normalizeText(
  input: string,
  options: { caseSensitive: boolean; ignoreSpaces: boolean },
): string {
  let s = input.normalize("NFC").trim().replace(MINUS_LIKE, "-").replace(/\.$/, "");
  s = options.ignoreSpaces ? s.replace(/\s+/g, "") : s.replace(/\s+/g, " ");
  return options.caseSensitive ? s : s.toLocaleLowerCase("pl");
}

function stripUnit(text: string, unit: string | undefined): string {
  if (!unit) return text;
  const trimmed = text.trim();
  return trimmed.toLocaleLowerCase("pl").endsWith(unit.toLocaleLowerCase("pl"))
    ? trimmed.slice(0, trimmed.length - unit.length)
    : trimmed;
}

/**
 * Krótka odpowiedź: porównanie z listą akceptowanych (liczby z tolerancją,
 * tekst po normalizacji). Wszystko albo nic — klucz może nie znać poprawnej
 * odmiennej formy, dlatego UI pozwala zmienić ocenę (samoocena).
 */
export function gradeOpenShort(
  content: OpenShortContent,
  key: OpenShortAnswerKey,
  response: OpenShortResponse | null,
  maxPoints: number,
): AutoGrade {
  const text = response?.text ?? "";
  let isCorrect = false;

  if (text.trim().length > 0) {
    if (content.answerFormat === "number") {
      const value = parseNumber(stripUnit(text, content.unit));
      const tolerance = key.numericTolerance ?? 0;
      isCorrect =
        value !== null &&
        key.accepted.some((a) => {
          const expected = parseNumber(a);
          return expected !== null && Math.abs(value - expected) <= tolerance + 1e-9;
        });
    } else {
      const options = {
        caseSensitive: key.caseSensitive,
        ignoreSpaces: content.answerFormat === "expression",
      };
      const given = normalizeText(text, options);
      isCorrect = key.accepted.some((a) => normalizeText(a, options) === given);
    }
  }

  const points = isCorrect ? maxPoints : 0;
  return {
    kind: "auto",
    points,
    maxPoints,
    outcome: outcomeFor(points, maxPoints),
    marks: {},
  };
}
