import { z } from "zod";
import {
  baseContentShape,
  hasUniqueIds,
  ItemIdSchema,
  ItemSchema,
  uniqueIdsMessage,
} from "./common";

/** Dobieranie: każdy element lewej kolumny przypisujemy do elementu prawej. */
export const MatchingContentSchema = z.object({
  ...baseContentShape,
  left: z.array(ItemSchema).min(2).max(10).refine(hasUniqueIds, uniqueIdsMessage),
  right: z.array(ItemSchema).min(2).max(12).refine(hasUniqueIds, uniqueIdsMessage),
});

const PairSchema = z.object({ left: ItemIdSchema, right: ItemIdSchema });

export const MatchingAnswerKeySchema = z.object({
  pairs: z.array(PairSchema).min(1),
});

export const MatchingResponseSchema = z.object({
  pairs: z.array(PairSchema),
});

export type MatchingContent = z.infer<typeof MatchingContentSchema>;
export type MatchingAnswerKey = z.infer<typeof MatchingAnswerKeySchema>;
export type MatchingResponse = z.infer<typeof MatchingResponseSchema>;
