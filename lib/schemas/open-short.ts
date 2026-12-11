import { z } from "zod";
import { baseContentShape } from "./common";

/** Krótka odpowiedź (liczba, słowo, wyrażenie) sprawdzana automatycznie lub samodzielnie. */
export const OpenShortContentSchema = z.object({
  ...baseContentShape,
  answerFormat: z.enum(["text", "number", "expression"]).default("text"),
  unit: z.string().optional(),
});

export const OpenShortAnswerKeySchema = z.object({
  /** Akceptowane odpowiedzi (po normalizacji). */
  accepted: z.array(z.string().trim().min(1)).min(1),
  caseSensitive: z.boolean().default(false),
  /** Dla answerFormat = "number": dopuszczalna odchyłka bezwzględna. */
  numericTolerance: z.number().nonnegative().optional(),
  /** Pełne rozwiązanie do samooceny. */
  solution: z.string().optional(),
});

export const OpenShortResponseSchema = z.object({ text: z.string() });

export type OpenShortContent = z.infer<typeof OpenShortContentSchema>;
export type OpenShortAnswerKey = z.infer<typeof OpenShortAnswerKeySchema>;
export type OpenShortResponse = z.infer<typeof OpenShortResponseSchema>;
