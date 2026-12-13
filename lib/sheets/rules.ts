import { parseHeader, taskLabel } from "./segment";
import type { Line, RulesEntry } from "./types";

const MARGIN_NUMBER = /^\d{1,2}(?:\.\d{1,2})?\.?$/;
const BODY_START = /^(?:\d+\s*pkt\s*[–—-]|Rozwi[aą]zanie|Przykładow|Poprawn|Odpowiedź)/i;

/** Czyści zapis odpowiedzi do samych liter/cyfr, np. „A, C” → „AC”, „P F P” → „PFP”. */
export function compactAnswer(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

const isKnownAnswer = (compact: string) =>
  /^[A-F]{1,6}$/.test(compact) ||
  /^[PF]{2,8}$/.test(compact) ||
  /^(?:[A-F]\d)+$/.test(compact) ||
  /^(?:\d[A-F])+$/.test(compact);

/**
 * Czyta zasady oceniania: sekcje „Zadanie N.” / „Zadanie N.K.” (klucz = „N” lub „N.K”).
 * Blok „Wymagania określone w podstawie programowej” jest pomijany — tekst zaczyna się od
 * pierwszego wiersza schematu („2 pkt – …”), „Rozwiązanie” albo „Przykładowe odpowiedzi”.
 * Odpowiedź zamknięta: linia po „Rozwiązanie” (lub „Odpowiedź: …”).
 */
export function parseRules(lines: readonly Line[]): Map<string, RulesEntry> {
  const entries = new Map<string, RulesEntry>();
  const bodies = new Map<string, string[]>();
  let current: string | null = null;
  let lastNumber = 0;

  for (const line of lines) {
    const header = parseHeader(line.text);
    if (header) {
      const label = taskLabel(header);
      if (!entries.has(label) && header.number >= lastNumber) {
        lastNumber = header.number;
        const points = /\(\s*(?:0\s*[–—-]\s*)?(\d{1,2})\s*\)/.exec(header.rest);
        entries.set(label, {
          label,
          page: line.page,
          text: "",
          ...(points ? { points: Number(points[1]) } : {}),
        });
        bodies.set(label, []);
        current = label;
        continue;
      }
    }
    if (current && !MARGIN_NUMBER.test(line.text)) bodies.get(current)!.push(line.text);
  }

  for (const [label, entry] of entries) {
    const body = bodies.get(label)!;
    const start = body.findIndex((l) => BODY_START.test(l));
    const kept = start === -1 ? [] : body.slice(start);
    entry.text = kept.join("\n").trim();

    for (let i = 0; i < kept.length; i++) {
      const same =
        /^Rozwi[aą]zanie\s*[:–—-]?\s*(.+)$/i.exec(kept[i]!) ??
        /^(?:Poprawna\s+)?odpowiedź\s*[:–—-]\s*(.+)$/i.exec(kept[i]!);
      const raw = same
        ? same[1]!
        : /^Rozwi[aą]zanie$/i.test(kept[i]!)
          ? kept[i + 1]
          : undefined;
      if (raw) {
        entry.answerRaw = raw.trim();
        const compact = compactAnswer(raw);
        if (isKnownAnswer(compact)) entry.answer = compact;
        break;
      }
    }
  }
  return entries;
}
