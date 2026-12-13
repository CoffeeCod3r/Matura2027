import type { Line, TextItem } from "./types";

/** Składa fragmenty tekstu jednej strony w linie (grupowanie po współrzędnej y). */
export function groupLines(
  items: readonly TextItem[],
  page: number,
  tolerance = 2.5,
): Line[] {
  const sorted = items
    .filter((i) => i.str.length > 0)
    .map((i) => ({ ...i }))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const groups: { y: number; items: TextItem[] }[] = [];
  for (const item of sorted) {
    const group = groups.find((g) => Math.abs(g.y - item.y) <= tolerance);
    if (group) group.items.push(item);
    else groups.push({ y: item.y, items: [item] });
  }

  const lines: Line[] = [];
  for (const group of groups) {
    const row = [...group.items].sort((a, b) => a.x - b.x);
    let text = "";
    let prevEnd: number | null = null;
    for (const item of row) {
      const needsSpace =
        prevEnd !== null &&
        item.x - prevEnd > 1.5 &&
        !/\s$/.test(text) &&
        !/^\s/.test(item.str);
      text += (needsSpace ? " " : "") + item.str;
      prevEnd = item.x + item.width;
    }
    text = text.replace(/\s+/g, " ").trim();
    if (text) lines.push({ page, y: group.y, x: row[0]!.x, text });
  }
  return lines.sort((a, b) => b.y - a.y);
}

/** Klucz powtarzalności: dokładny tekst; cyfry normalizujemy tylko w liniach wyglądających na numerację stron. */
const normalizeForRepeat = (text: string) => {
  const lower = text.toLowerCase().replace(/\s+/g, " ").trim();
  return /\b(?:strona|str\.?)\b|^\d{1,3}\s*(?:\/|z)\s*\d{1,3}$/.test(lower)
    ? lower.replace(/\d+/g, "#")
    : lower;
};

/**
 * Usuwa nagłówki i stopki (linie powtarzające się na większości stron, numery stron,
 * kody arkusza). Zwraca linie bez nich oraz liczbę usuniętych.
 */
export function stripRepeated(
  lines: readonly Line[],
  pageCount: number,
): { lines: Line[]; removed: number } {
  const perText = new Map<string, Set<number>>();
  for (const line of lines) {
    const key = normalizeForRepeat(line.text);
    perText.set(key, (perText.get(key) ?? new Set()).add(line.page));
  }
  const threshold = Math.max(3, Math.ceil(pageCount * 0.4));
  const isRepeated = (line: Line) => {
    const key = normalizeForRepeat(line.text);
    return perText.get(key)!.size >= threshold && line.text.length < 120;
  };
  const isPageNumber = (line: Line) =>
    /^(?:strona|str\.?)\s*\d+(?:\s*(?:z|\/)\s*\d+)?$/i.test(line.text) ||
    /^\d{1,3}\s*\/\s*\d{1,3}$/.test(line.text);

  const kept = lines.filter((l) => !isRepeated(l) && !isPageNumber(l));
  return { lines: kept, removed: lines.length - kept.length };
}

/** Łączy kolejne linie w akapity: przerwa większa niż 1,5× mediana odstępu = nowy akapit. */
export function toParagraphs(lines: readonly Line[]): string[] {
  if (lines.length === 0) return [];
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]!.page === lines[i - 1]!.page) gaps.push(lines[i - 1]!.y - lines[i]!.y);
  }
  const sortedGaps = [...gaps].sort((a, b) => a - b);
  // dolny kwartyl: typowy odstęp między liniami jednego akapitu
  const median = sortedGaps.length
    ? sortedGaps[Math.floor(sortedGaps.length * 0.25)]!
    : 12;

  const paragraphs: string[] = [];
  let current = lines[0]!.text;
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1]!;
    const line = lines[i]!;
    const newPage = line.page !== prev.page;
    const bigGap =
      (!newPage && prev.y - line.y > median * 1.5) || /^[•▪●]\s/.test(line.text);
    if (bigGap) {
      paragraphs.push(current);
      current = line.text;
    } else if (/-$/.test(current) && /^[a-ząćęłńóśźż]/.test(line.text)) {
      current = current.slice(0, -1) + line.text; // przeniesienie wyrazu
    } else {
      current += " " + line.text;
    }
  }
  paragraphs.push(current);
  return paragraphs.map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
}
