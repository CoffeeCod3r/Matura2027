import { z } from "zod";
import {
  baseContentShape,
  hasUniqueIds,
  ItemIdSchema,
  ItemSchema,
  uniqueIdsMessage,
} from "./common";

/** Kilka poprawnych odpowiedzi; `correct` to zbiór identyfikatorów. */
export const ClosedMultiContentSchema = z.object({
  ...baseContentShape,
  options: z.array(ItemSchema).min(3).max(8).refine(hasUniqueIds, uniqueIdsMessage),
});

export const ClosedMultiAnswerKeySchema = z.object({
  correct: z.array(ItemIdSchema).min(1),
});

export const ClosedMultiResponseSchema = z.object({
  selected: z.array(ItemIdSchema),
});

export type ClosedMultiContent = z.infer<typeof ClosedMultiContentSchema>;
export type ClosedMultiAnswerKey = z.infer<typeof ClosedMultiAnswerKeySchema>;
export type ClosedMultiResponse = z.infer<typeof ClosedMultiResponseSchema>;
