import { z } from "zod";
import { baseContentShape, MarkdownSchema } from "./common";

export const EssayFormSchema = z.enum([
  "rozprawka",
  "interpretacja",
  "wypracowanie",
  "wypowiedz-pisemna",
  "streszczenie",
  "inna",
]);

/** Wypracowanie / wypowiedź pisemna z wymaganym zakresem słów. */
export const EssayContentSchema = z
  .object({
    ...baseContentShape,
    form: EssayFormSchema,
    minWords: z.number().int().positive().optional(),
    maxWords: z.number().int().positive().optional(),
  })
  .refine(
    (c) =>
      c.minWords === undefined || c.maxWords === undefined || c.minWords <= c.maxWords,
    {
      message: "minWords nie może być większe niż maxWords",
      path: ["minWords"],
    },
  );

export const EssayCriterionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  maxPoints: z.number().positive(),
  descriptors: z
    .array(z.object({ points: z.number().nonnegative(), description: MarkdownSchema }))
    .min(1),
});

/** Kryteria oceny (np. CKE: realizacja tematu, kompozycja, język, ortografia…). */
export const EssayAnswerKeySchema = z.object({
  criteria: z.array(EssayCriterionSchema).min(1),
  modelAnswer: MarkdownSchema.optional(),
});

export const EssayResponseSchema = z.object({ text: z.string() });

export type EssayContent = z.infer<typeof EssayContentSchema>;
export type EssayAnswerKey = z.infer<typeof EssayAnswerKeySchema>;
export type EssayResponse = z.infer<typeof EssayResponseSchema>;
