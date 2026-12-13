import type { PageItem } from "./types";

export type PfRow = { id: string; text: string };

/**
 * Odczytuje tabelę „stwierdzenie | P | F” z pozycji fragmentów tekstu. W arkuszach CKE numer wiersza
 * („1.”) i litery P/F stoją w połowie wysokości komórki, a treść stwierdzenia zajmuje linie nad i pod
 * nimi — zwykłe grupowanie po linii miesza je z marginesem. Tu każdy fragment kolumny tekstowej trafia
 * do najbliższego (w pionie) wiersza.
 *
 * Region: strona `page`, y w przedziale (yBottom, yTop). Zwraca null, gdy nie znaleziono tabeli.
 */
export function readPfTable(
  items: readonly PageItem[],
  page: number,
  yTop: number,
  yBottom: number,
): PfRow[] | null {
  const region = items.filter(
    (i) => i.page === page && i.str.trim() && i.y < yTop && i.y > yBottom,
  );
  const letters = region.filter((i) => i.str.trim() === "P" || i.str.trim() === "F");
  if (letters.length < 2) return null;
  const pX = Math.min(...letters.filter((i) => i.str.trim() === "P").map((i) => i.x));
  if (!Number.isFinite(pX)) return null;

  const numbered = region
    .filter(
      (i) =>
        /^\d{1,2}\.$/.test(i.str.trim()) &&
        i.x < pX - 100 &&
        letters.some((l) => Math.abs(l.y - i.y) < 4),
    )
    .sort((a, b) => b.y - a.y);
  // w części arkuszy wiersze nie mają numerów — wtedy wiersz wyznacza litera P
  const marks = letters.filter((l) => l.str.trim() === "P").sort((a, b) => b.y - a.y);
  const anchors: { id: string; y: number; x: number }[] =
    numbered.length >= 2
      ? numbered.map((a) => ({ id: a.str.trim().replace(".", ""), y: a.y, x: a.x }))
      : marks.map((m, n) => ({ id: String(n + 1), y: m.y, x: 0 }));
  if (anchors.length < 2) return null;
  const left =
    numbered.length >= 2
      ? Math.max(...anchors.map((a) => a.x)) + 8
      : Math.min(...region.filter((i) => i.x < pX - 100).map((i) => i.x)) - 1;
  const anchorItems = new Set<PageItem>(numbered.length >= 2 ? numbered : []);

  const cells = anchors.map((a) => ({ id: a.id, y: a.y, parts: [] as PageItem[] }));
  const body = region.filter((i) => i.x >= left && i.x < pX - 8 && !anchorItems.has(i));
  for (const item of body) {
    let best = cells[0]!;
    for (const c of cells)
      if (Math.abs(c.y - item.y) < Math.abs(best.y - item.y)) best = c;
    // tekst dalej niż 45 pt od każdego wiersza to już nie komórka tabeli
    if (Math.abs(best.y - item.y) <= 45) best.parts.push(item);
  }

  return cells.map((c) => {
    const sorted = [...c.parts].sort((a, b) => b.y - a.y || a.x - b.x);
    let text = "";
    let prev: PageItem | null = null;
    for (const part of sorted) {
      if (prev) {
        const newLine = Math.abs(part.y - prev.y) > 2;
        const gap = part.x - (prev.x + prev.width) > 1.5;
        if ((newLine || gap) && !/\s$/.test(text) && !/^\s/.test(part.str)) text += " ";
      }
      text += part.str;
      prev = part;
    }
    // ostatni wiersz bywa poprzedzony końcówką polecenia („… albo F – jeśli jest fałszywe.”)
    const cleaned = text.replace(/^.*?jeśli (?:jest )?fałszywe\.?\s*/i, "");
    return { id: c.id, text: cleaned.replace(/\s+/g, " ").trim() };
  });
}
