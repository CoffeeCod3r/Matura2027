import { z } from "zod";
import {
  baseContentShape,
  hasUniqueIds,
  ItemIdSchema,
  ItemSchema,
  uniqueIdsMessage,
} from "./common";

/** Jedna poprawna odpowiedź spośród 2–6 opcji. */
export const ClosedSingleContentSchema = z.object({
  ...baseContentShape,
  options: z.array(ItemSchema).min(2).max(6).refine(hasUniqueIds, uniqueIdsMessage),
});

export const ClosedSingleAnswerKeySchema = z.object({ correct: ItemIdSchema });

export const ClosedSingleResponseSchema = z.object({ selected: ItemIdSchema });

export type ClosedSingleContent = z.infer<typeof ClosedSingleContentSchema>;
export type ClosedSingleAnswerKey = z.infer<typeof ClosedSingleAnswerKeySchema>;
export type ClosedSingleResponse = z.infer<typeof ClosedSingleResponseSchema>;
