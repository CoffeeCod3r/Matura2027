import { z } from "zod";
import { CardFieldsSchema, CardKindSchema, type CardFields } from "./schemas";

export type ImportRow = {
  /** `przedmiot/cke_code` albo undefined (wtedy dział wybrany w formularzu). */
  topic?: string;
  externalId?: string;
  fields: CardFields;
};
export type ImportError = { line: number; message: string };
export type ImportResult = { rows: ImportRow[]; errors: ImportError[] };

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_CHARS = 1_000_000;

const LIST_SPLIT = /\s*[;|]\s*/;

const RawSchema = z
  .object({
    id: z.string().trim().min(1).max(200).optional(),
    topic: z.string().trim().min(1).max(200).optional(),
    kind: CardKindSchema.optional(),
    front: z.string().optional(),
    back: z.string().optional(),
    example: z.string().optional(),
    partOfSpeech: z.string().optional(),
    part_of_speech: z.string().optional(),
    note: z.string().optional(),
    author: z.string().optional(),
    epoch: z.string().optional(),
    problems: z.union([z.string(), z.array(z.string())]).optional(),
    motifs: z.union([z.string(), z.array(z.string())]).optional(),
  })
  .strict();

const asList = (value: string | string[] | undefined): string[] | undefined => {
  if (value === undefined) return undefined;
  const items = Array.isArray(value) ? value : value.split(LIST_SPLIT);
  return items.map((s) => s.trim()).filter(Boolean);
};

const blank = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

function toRow(raw: z.infer<typeof RawSchema>): ImportRow | string {
  const kind = raw.kind ?? "basic";
  const candidate: Record<string, unknown> = {
    kind,
    front: blank(raw.front),
    back: blank(raw.back),
  };
  if (kind === "formula") candidate.note = blank(raw.note);
  if (kind === "vocab") {
    candidate.example = blank(raw.example);
    candidate.partOfSpeech = blank(raw.partOfSpeech ?? raw.part_of_speech);
  }
  if (kind === "reading") {
    candidate.author = blank(raw.author);
    candidate.epoch = blank(raw.epoch);
    candidate.problems = asList(raw.problems) ?? [];
    candidate.motifs = asList(raw.motifs) ?? [];
    delete candidate.back; // tył lektury składa się z pól
  }
  const parsed = CardFieldsSchema.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return `${issue?.path.join(".") || "fiszka"}: ${issue?.message ?? "niepoprawne dane"}`;
  }
  return {
    ...(raw.topic ? { topic: raw.topic } : {}),
    ...(raw.id ? { externalId: raw.id } : {}),
    fields: parsed.data,
  };
}

/** Rozbija CSV (RFC 4180: cudzysłowy, podwójny cudzysłów, nowe linie w polach); separator wykrywany z nagłówka. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ",": 0, ";": 0, "\t": 0 };
  for (const ch of firstLine) if (ch in counts) counts[ch as keyof typeof counts] += 1;
  const delimiter = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    ",") as "," | ";" | "\t";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function fromRecords(records: unknown[], firstLine: number): ImportResult {
  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  records.forEach((record, index) => {
    const line = firstLine + index;
    const raw = RawSchema.safeParse(record);
    if (!raw.success) {
      const issue = raw.error.issues[0];
      errors.push({
        line,
        message:
          issue?.code === "unrecognized_keys"
            ? `nieznane pola: ${issue.keys.join(", ")}`
            : `${issue?.path.join(".") || "wiersz"}: ${issue?.message ?? "niepoprawne dane"}`,
      });
      return;
    }
    const row = toRow(raw.data);
    if (typeof row === "string") errors.push({ line, message: row });
    else rows.push(row);
  });
  return { rows, errors };
}

/** Wczytuje fiszki z CSV (nagłówek w pierwszym wierszu) albo JSON (tablica lub `{ "cards": [...] }`). */
export function parseCardImport(input: string, format: "csv" | "json"): ImportResult {
  if (input.length > MAX_IMPORT_CHARS) {
    return { rows: [], errors: [{ line: 0, message: "plik jest zbyt duży (max 1 MB)" }] };
  }
  if (format === "json") {
    let data: unknown;
    try {
      data = JSON.parse(input);
    } catch {
      return { rows: [], errors: [{ line: 0, message: "niepoprawny JSON" }] };
    }
    const list = Array.isArray(data)
      ? data
      : data && typeof data === "object" && "cards" in data && Array.isArray(data.cards)
        ? data.cards
        : null;
    if (!list) {
      return {
        rows: [],
        errors: [
          { line: 0, message: 'oczekiwano tablicy fiszek albo { "cards": [...] }' },
        ],
      };
    }
    if (list.length > MAX_IMPORT_ROWS) return tooMany();
    return fromRecords(list, 1);
  }

  const table = parseCsv(input);
  const [header, ...body] = table;
  if (!header) return { rows: [], errors: [{ line: 0, message: "pusty plik" }] };
  if (body.length > MAX_IMPORT_ROWS) return tooMany();
  const columns = header.map((h) => h.trim());
  const records = body.map((cells) => {
    const record: Record<string, string> = {};
    columns.forEach((name, i) => {
      const value = cells[i]?.trim();
      if (name && value) record[name] = value;
    });
    return record;
  });
  return fromRecords(records, 2);
}

const tooMany = (): ImportResult => ({
  rows: [],
  errors: [{ line: 0, message: `za dużo fiszek (max ${MAX_IMPORT_ROWS} naraz)` }],
});
