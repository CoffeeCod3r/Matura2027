import { z } from "zod";
import { baseContentShape, MarkdownSchema } from "./common";

/** Rozbudowana odpowiedź/rozwiązanie (np. zadanie z tokiem rozumowania) oceniana wg kryteriów. */
export const OpenLongContentSchema = z.object({
  ...baseContentShape,
  maxWords: z.number().int().positive().optional(),
});

export const RubricItemSchema = z.object({
  criterion: MarkdownSchema,
  points: z.number().positive(),
});

export const OpenLongAnswerKeySchema = z.object({
  rubric: z.array(RubricItemSchema).min(1),
  modelAnswer: MarkdownSchema,
});

export const OpenLongResponseSchema = z.object({ text: z.string() });

export type OpenLongContent = z.infer<typeof OpenLongContentSchema>;
export type OpenLongAnswerKey = z.infer<typeof OpenLongAnswerKeySchema>;
export type OpenLongResponse = z.infer<typeof OpenLongResponseSchema>;
