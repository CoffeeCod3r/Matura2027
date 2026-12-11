import { z } from "zod";
import {
  baseContentShape,
  hasUniqueIds,
  ItemIdSchema,
  ItemSchema,
  uniqueIdsMessage,
} from "./common";

/** Zestaw stwierdzeń do oceny jako prawda/fałsz (jak „P/F” na maturze). */
export const TrueFalseContentSchema = z.object({
  ...baseContentShape,
  statements: z.array(ItemSchema).min(1).max(8).refine(hasUniqueIds, uniqueIdsMessage),
});

const VerdictSchema = z.object({ id: ItemIdSchema, value: z.boolean() });

export const TrueFalseAnswerKeySchema = z.object({
  verdicts: z.array(VerdictSchema).min(1),
});

export const TrueFalseResponseSchema = z.object({
  verdicts: z.array(VerdictSchema),
});

export type TrueFalseContent = z.infer<typeof TrueFalseContentSchema>;
export type TrueFalseAnswerKey = z.infer<typeof TrueFalseAnswerKeySchema>;
export type TrueFalseResponse = z.infer<typeof TrueFalseResponseSchema>;
