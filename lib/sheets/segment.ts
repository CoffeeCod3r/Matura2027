import { toParagraphs } from "./lines";
import type { Line, RawTask } from "./types";

export type Segmentation = { tasks: RawTask[]; warnings: string[] };

const HEADER = /^Zadanie\s+(\d{1,2})(?:\.(\d{1,2}))?\s*\.?\s*(.*)$/i;
const SHARED_START = /^Zadania\s+(\d{1,2})\s*[–—-]\s*(\d{1,2})\b(.*)$/i;
const PART_START = /^(?:CZĘŚĆ|Część)\s+([IVX]+|\d)\b[.:\s–—-]*(.*)$/;
const POINTS = /\(\s*(?:0\s*[–—-]\s*)?(\d{1,2})\s*(?:pkt|p\.?|punkt\w*)?\s*\)/i;
/** Sam numer na marginesie (np. „7.1.” albo „3”) — szum układu arkusza CKE. */
const MARGIN_NUMBER = /^\d{1,2}(?:\.\d{1,2})?\.?$/;
/** Linie do pisania (kropki), pola „Miejsce dla egzaminatora”, ramki punktów „0–1–2” — szum arkusza. */
const NOISE = /^(?:[.…_\s-]{8,}|Miejsce dla|egzaminatora|(?:\d\s*[–—-]\s*)+\d?)$/i;
/** Ramka punktów sklejona z początkiem polecenia: „0–1 Na podstawie…”, „0–1–2 Rozstrzygnij…”. */
const POINTS_PREFIX = /^(?:\d\s*[–—-]\s*)+(?:\d(?=\s|$)\s*)?/;
/** Ramki punktów wmieszane w środek linii: „… Sagana 0–1 albo …” (zawsze zaczynają się od 0, więc nie ruszają lat). */
const INLINE_POINTS = /(?<=\s)0\s*[–—-]\s*\d(?:\s*[–—-]\s*\d){0,3}(?=\s|$)\s?/g;
const INTRO_MIN_CHARS = 300;

/** Usuwa numery z marginesu doklejone przed/za nagłówkiem: „1. Zadanie 1. (0–1)”, „Zadanie 3. (0–2) 3.”. */
export function normalizeHeader(text: string): string {
  let t = text.replace(/^\d{1,2}(?:\.\d{1,2})?\.\s+(?=Zadanie\s+\d)/i, "");
  if (/^Zadanie\s+\d/i.test(t)) t = t.replace(/(?<=\))\s+\d{1,2}(?:\.\d{1,2})?\.$/, "");
  return t.trim();
}

export type ParsedHeader = { number: number; sub: number | null; rest: string };

export function parseHeader(text: string): ParsedHeader | null {
  const m = HEADER.exec(normalizeHeader(text));
  if (!m) return null;
  return { number: Number(m[1]), sub: m[2] ? Number(m[2]) : null, rest: m[3]!.trim() };
}

export const taskLabel = (t: { number: number; sub: number | null }) =>
  t.sub === null ? String(t.number) : `${t.number}.${t.sub}`;

/** Punkty z nagłówka zadania: „(0–2)”, „(2 pkt)”. */
export function parsePoints(text: string): number | null {
  const m = POINTS.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

/**
 * Dzieli linie arkusza na zadania wg nagłówków „Zadanie N.” i „Zadanie N.K.” (podzadania).
 * Numery muszą rosnąć (odporność na fałszywe trafienia w treści). Nagłówek bez punktów, po którym
 * następują podzadania N.K, staje się materiałem wspólnym tych podzadań; bloki „Zadania N–M …”
 * też; „Część I …” ustawia część arkusza.
 */
export function segmentTasks(lines: readonly Line[]): Segmentation {
  const tasks: RawTask[] = [];
  const warnings: string[] = [];
  const shared: RawTask["shared"] = [];

  let part: string | null = null;
  let current: RawTask | null = null;
  let sharedBlock: { from: number; to: number; lines: Line[] } | null = null;
  let intro: { part: string; lines: Line[] } | null = null;
  const partMaterials: { part: string; text: string }[] = [];
  const closeIntro = () => {
    if (!intro) return;
    const text = toParagraphs(intro.lines).join("\n\n");
    if (text.length >= INTRO_MIN_CHARS) partMaterials.push({ part: intro.part, text });
    intro = null;
  };
  let lastNumber = 0;
  let lastSub = 0;

  const closeShared = () => {
    if (!sharedBlock) return;
    const text = sharedBlock.lines
      .map((l) => l.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    shared.push({
      from: sharedBlock.from,
      to: sharedBlock.to,
      text,
      note: `materiał wspólny dla zadań ${sharedBlock.from}–${sharedBlock.to} — sprawdź podział`,
    });
    sharedBlock = null;
  };

  for (const line of lines) {
    const header = parseHeader(line.text);
    if (header) {
      const { number, sub } = header;
      // pierwszy nagłówek może mieć dowolny numer (arkusz 2 polskiego PP zaczyna się od zadania 15)
      const nextTop =
        number > lastNumber &&
        (lastNumber === 0 ? number <= 40 : number <= lastNumber + 3);
      const nextSub =
        sub !== null &&
        ((number === lastNumber && sub === lastSub + 1) || (nextTop && sub === 1));
      const nextPlain = sub === null && nextTop;
      if (nextPlain || nextSub) {
        closeShared();
        closeIntro();
        if (nextTop && lastNumber > 0 && number !== lastNumber + 1)
          warnings.push(
            `brak zadania ${lastNumber + 1}… (po zadaniu ${lastNumber} następuje ${number})`,
          );
        lastNumber = number;
        lastSub = sub ?? 0;
        current = {
          number,
          sub,
          part,
          points: parsePoints(header.rest),
          lines: [],
          headerText: header.rest,
          startPage: line.page,
          startY: line.y,
          endPage: line.page,
          shared: [],
        };
        tasks.push(current);
        continue;
      }
    }

    const sharedStart = SHARED_START.exec(line.text);
    if (sharedStart) {
      closeShared();
      sharedBlock = {
        from: Number(sharedStart[1]),
        to: Number(sharedStart[2]),
        lines: [line],
      };
      current = null;
      continue;
    }

    const partStart = PART_START.exec(line.text);
    if (partStart && line.text.length < 90) {
      closeShared();
      closeIntro();
      part = `Część ${partStart[1]}${partStart[2] ? ` — ${partStart[2].trim()}` : ""}`;
      current = null;
      intro = { part, lines: [] };
      continue;
    }

    // koniec treści zadania: miejsce na odpowiedź i tabele egzaminatora
    if (
      /^(?:WYPRACOWANIE|BRUDNOPIS|Tabele wypełnia egzaminator)/.test(line.text) &&
      current
    ) {
      current = null;
      continue;
    }
    if (MARGIN_NUMBER.test(line.text) || NOISE.test(line.text)) continue;
    const text = line.text.replace(POINTS_PREFIX, "").replace(INLINE_POINTS, "").trim();
    if (!text) continue;
    if (intro) {
      intro.lines.push({ ...line, text });
    } else if (sharedBlock) {
      sharedBlock.lines.push({ ...line, text });
    } else if (current) {
      if (current.points === null && current.lines.length < 2)
        current.points = parsePoints(text);
      current.lines.push({ ...line, text });
      current.endPage = line.page;
    }
  }
  closeShared();
  closeIntro();

  // „Zadanie N.” bez punktów, po którym są podzadania N.K → materiał wspólny podzadań
  const result: RawTask[] = [];
  for (const task of tasks) {
    const hasSubs =
      task.sub === null && tasks.some((t) => t.number === task.number && t.sub !== null);
    if (hasSubs && task.points === null) {
      const text = [task.headerText, ...task.lines.map((l) => l.text)]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) {
        shared.push({
          from: task.number,
          to: task.number,
          text,
          note: `materiał wspólny dla podzadań ${task.number}.x — sprawdź podział`,
        });
      }
      continue;
    }
    result.push(task);
  }
  for (const task of result) {
    task.shared = [
      ...shared.filter((s) => task.number >= s.from && task.number <= s.to),
      ...partMaterials
        .filter((pm) => pm.part === task.part)
        .map((pm) => ({
          from: task.number,
          to: task.number,
          text: pm.text,
          note: "tekst źródłowy całej części dołączony do zadania — przytnij do właściwego fragmentu",
        })),
    ];
  }
  if (result.length === 0) warnings.push("nie wykryto żadnego nagłówka „Zadanie N.”");
  return { tasks: result, warnings };
}
