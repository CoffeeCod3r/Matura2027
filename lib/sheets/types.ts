/** Fragment tekstu z PDF wraz z pozycją (układ współrzędnych PDF: y rośnie w górę). */
export type TextItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Line = {
  page: number;
  /** pozycja linii bazowej (PDF, y rośnie w górę) */
  y: number;
  x: number;
  text: string;
};

/** Prostokąt w układzie PDF (punkty). */
export type Rect = { x: number; y: number; w: number; h: number };

export type PageImage = { page: number; rect: Rect };

export type PageItem = TextItem & { page: number };

export type PdfContent = {
  /** surowe fragmenty tekstu z pozycjami (do odczytu tabel) */
  items: PageItem[];
  pages: number;
  lines: Line[];
  images: PageImage[];
  pageSizes: { w: number; h: number }[];
};

/** Zadanie wykryte w tekście arkusza. */
export type RawTask = {
  number: number;
  /** numer podzadania (7.1 → 1) albo null */
  sub: number | null;
  part: string | null;
  points: number | null;
  /** tekst bez nagłówka „Zadanie N. (0–2)” */
  lines: Line[];
  headerText: string;
  startPage: number;
  /** pozycja y nagłówka zadania na stronie startPage */
  startY: number;
  endPage: number;
  /** materiał wspólny z bloków „Zadania N–M …” */
  shared: { from: number; to: number; text: string; note: string }[];
};

export type Classified = {
  type:
    | "closed_single"
    | "closed_multi"
    | "true_false"
    | "matching"
    | "open_short"
    | "open_long"
    | "essay";
  prompt: string;
  options?: { id: string; text: string }[];
  statements?: { id: string; text: string }[];
  left?: { id: string; text: string }[];
  right?: { id: string; text: string }[];
  minWords?: number;
  maxWords?: number;
  essayForm?: string;
  notes: string[];
};

export type RulesEntry = {
  label: string;
  page: number;
  /** surowy tekst sekcji zasad dla zadania */
  text: string;
  /** odpowiedź zamknięta, jeśli rozpoznana: litery A–D lub P/F */
  answer?: string;
  /** surowy zapis odpowiedzi z zasad (np. „A1, B4”) */
  answerRaw?: string;
  points?: number;
};
