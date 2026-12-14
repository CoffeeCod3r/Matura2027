import { z } from "zod";

export const CARD_KINDS = ["basic", "formula", "vocab", "reading"] as const;
export const CardKindSchema = z.enum(CARD_KINDS);
export type CardKind = z.infer<typeof CardKindSchema>;

export const CARD_KIND_LABELS: Record<CardKind, string> = {
  basic: "Zwykła",
  formula: "Wzór",
  vocab: "Słówko",
  reading: "Lektura",
};

const text = (max = 4000) => z.string().trim().min(1, "Pole nie może być puste").max(max);
const optionalText = (max = 2000) => z.string().trim().max(max).optional();

/** Zwykła fiszka: przód i tył (Markdown). */
export const BasicFieldsSchema = z.object({
  kind: z.literal("basic"),
  front: text(),
  back: text(),
});

/** Wzór: przód = nazwa/pytanie, tył = wzór w KaTeX (`$…$`, `$$…$$`) z opcjonalnym objaśnieniem. */
export const FormulaFieldsSchema = z.object({
  kind: z.literal("formula"),
  front: text(),
  back: text(),
  note: optionalText(),
});

/** Słówko angielskie z przykładem użycia. */
export const VocabFieldsSchema = z.object({
  kind: z.literal("vocab"),
  front: text(200), // słówko / zwrot po angielsku
  back: text(500), // tłumaczenie
  example: text(500),
  partOfSpeech: optionalText(40),
});

/** Lektura: tytuł → autor, epoka, problematyka, motywy. */
export const ReadingFieldsSchema = z.object({
  kind: z.literal("reading"),
  front: text(300), // tytuł
  author: text(200),
  epoch: text(200),
  problems: z.array(text(300)).min(1).max(12),
  motifs: z.array(text(200)).max(20).default([]),
});

export const CardFieldsSchema = z.discriminatedUnion("kind", [
  BasicFieldsSchema,
  FormulaFieldsSchema,
  VocabFieldsSchema,
  ReadingFieldsSchema,
]);
export type CardFields = z.infer<typeof CardFieldsSchema>;

/** Dane specyficzne dla typu, zapisywane w `cards.data` (do edycji/eksportu). */
export const CardDataSchema = z.object({
  note: z.string().optional(),
  example: z.string().optional(),
  partOfSpeech: z.string().optional(),
  author: z.string().optional(),
  epoch: z.string().optional(),
  problems: z.array(z.string()).optional(),
  motifs: z.array(z.string()).optional(),
});
export type CardData = z.infer<typeof CardDataSchema>;

const bullet = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/** Z pól typu składa przód i tył (Markdown) wyświetlane w nauce oraz dane strukturalne. */
export function buildSides(fields: CardFields): {
  kind: CardKind;
  front: string;
  back: string;
  data: CardData;
} {
  switch (fields.kind) {
    case "basic":
      return { kind: "basic", front: fields.front, back: fields.back, data: {} };
    case "formula":
      return {
        kind: "formula",
        front: fields.front,
        back: fields.note ? `${fields.back}\n\n${fields.note}` : fields.back,
        data: fields.note ? { note: fields.note } : {},
      };
    case "vocab":
      return {
        kind: "vocab",
        front: fields.front,
        back: `**${fields.back}**\n\n*${fields.example}*`,
        data: {
          example: fields.example,
          ...(fields.partOfSpeech ? { partOfSpeech: fields.partOfSpeech } : {}),
        },
      };
    case "reading":
      return {
        kind: "reading",
        front: fields.front,
        back: [
          `**Autor:** ${fields.author}`,
          `**Epoka:** ${fields.epoch}`,
          `**Problematyka:**\n${bullet(fields.problems)}`,
          ...(fields.motifs.length ? [`**Motywy:** ${fields.motifs.join(", ")}`] : []),
        ].join("\n\n"),
        data: {
          author: fields.author,
          epoch: fields.epoch,
          problems: fields.problems,
          motifs: fields.motifs,
        },
      };
  }
}
