/**
 * Kształty JSONB w tabelach `tasks` (content, answer_key) i `answers` (response)
 * dla każdego typu zadania (`task_type`). Każdy plik opisuje jeden typ.
 *
 * Używaj `parseTaskPayload` na granicy danych (seed, odczyt z bazy, server actions)
 * i `parseResponse` dla odpowiedzi ucznia.
 */
import { z } from "zod";
import {
  ClosedSingleAnswerKeySchema,
  ClosedSingleContentSchema,
  ClosedSingleResponseSchema,
} from "./closed-single";
import {
  ClosedMultiAnswerKeySchema,
  ClosedMultiContentSchema,
  ClosedMultiResponseSchema,
} from "./closed-multi";
import {
  TrueFalseAnswerKeySchema,
  TrueFalseContentSchema,
  TrueFalseResponseSchema,
} from "./true-false";
import {
  MatchingAnswerKeySchema,
  MatchingContentSchema,
  MatchingResponseSchema,
} from "./matching";
import {
  OpenShortAnswerKeySchema,
  OpenShortContentSchema,
  OpenShortResponseSchema,
} from "./open-short";
import {
  OpenLongAnswerKeySchema,
  OpenLongContentSchema,
  OpenLongResponseSchema,
} from "./open-long";
import { EssayAnswerKeySchema, EssayContentSchema, EssayResponseSchema } from "./essay";
import { CodeAnswerKeySchema, CodeContentSchema, CodeResponseSchema } from "./code";
import { SqlAnswerKeySchema, SqlContentSchema, SqlResponseSchema } from "./sql";

export * from "./common";
export * from "./closed-single";
export * from "./closed-multi";
export * from "./true-false";
export * from "./matching";
export * from "./open-short";
export * from "./open-long";
export * from "./essay";
export * from "./code";
export * from "./sql";

export const TaskTypeSchema = z.enum([
  "closed_single",
  "closed_multi",
  "true_false",
  "matching",
  "open_short",
  "open_long",
  "essay",
  "code",
  "sql",
]);
export type TaskType = z.infer<typeof TaskTypeSchema>;

export const TaskSourceSchema = z.enum(["cke", "ai", "own"]);
export type TaskSource = z.infer<typeof TaskSourceSchema>;

export const GradedBySchema = z.enum(["auto", "self", "ai"]);
export type GradedBy = z.infer<typeof GradedBySchema>;

export const AttemptModeSchema = z.enum(["topic_test", "exam"]);
export type AttemptMode = z.infer<typeof AttemptModeSchema>;

export const TASK_SCHEMAS = {
  closed_single: {
    content: ClosedSingleContentSchema,
    answerKey: ClosedSingleAnswerKeySchema,
    response: ClosedSingleResponseSchema,
  },
  closed_multi: {
    content: ClosedMultiContentSchema,
    answerKey: ClosedMultiAnswerKeySchema,
    response: ClosedMultiResponseSchema,
  },
  true_false: {
    content: TrueFalseContentSchema,
    answerKey: TrueFalseAnswerKeySchema,
    response: TrueFalseResponseSchema,
  },
  matching: {
    content: MatchingContentSchema,
    answerKey: MatchingAnswerKeySchema,
    response: MatchingResponseSchema,
  },
  open_short: {
    content: OpenShortContentSchema,
    answerKey: OpenShortAnswerKeySchema,
    response: OpenShortResponseSchema,
  },
  open_long: {
    content: OpenLongContentSchema,
    answerKey: OpenLongAnswerKeySchema,
    response: OpenLongResponseSchema,
  },
  essay: {
    content: EssayContentSchema,
    answerKey: EssayAnswerKeySchema,
    response: EssayResponseSchema,
  },
  code: {
    content: CodeContentSchema,
    answerKey: CodeAnswerKeySchema,
    response: CodeResponseSchema,
  },
  sql: {
    content: SqlContentSchema,
    answerKey: SqlAnswerKeySchema,
    response: SqlResponseSchema,
  },
} as const satisfies Record<
  TaskType,
  { content: z.ZodType; answerKey: z.ZodType; response: z.ZodType }
>;

function ids(items: readonly { id: string }[]): Set<string> {
  return new Set(items.map((i) => i.id));
}

/** `content` + `answer_key` jako jedna całość, z kontrolą spójności (np. poprawna opcja istnieje). */
export const TaskPayloadSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("closed_single"),
      content: ClosedSingleContentSchema,
      answerKey: ClosedSingleAnswerKeySchema,
    }),
    z.object({
      type: z.literal("closed_multi"),
      content: ClosedMultiContentSchema,
      answerKey: ClosedMultiAnswerKeySchema,
    }),
    z.object({
      type: z.literal("true_false"),
      content: TrueFalseContentSchema,
      answerKey: TrueFalseAnswerKeySchema,
    }),
    z.object({
      type: z.literal("matching"),
      content: MatchingContentSchema,
      answerKey: MatchingAnswerKeySchema,
    }),
    z.object({
      type: z.literal("open_short"),
      content: OpenShortContentSchema,
      answerKey: OpenShortAnswerKeySchema,
    }),
    z.object({
      type: z.literal("open_long"),
      content: OpenLongContentSchema,
      answerKey: OpenLongAnswerKeySchema,
    }),
    z.object({
      type: z.literal("essay"),
      content: EssayContentSchema,
      answerKey: EssayAnswerKeySchema,
    }),
    z.object({
      type: z.literal("code"),
      content: CodeContentSchema,
      answerKey: CodeAnswerKeySchema,
    }),
    z.object({
      type: z.literal("sql"),
      content: SqlContentSchema,
      answerKey: SqlAnswerKeySchema,
    }),
  ])
  .superRefine((task, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: "custom", message, path: ["answerKey"] });

    switch (task.type) {
      case "closed_single":
        if (!ids(task.content.options).has(task.answerKey.correct)) {
          fail("Poprawna odpowiedź nie istnieje wśród opcji");
        }
        break;
      case "closed_multi": {
        const known = ids(task.content.options);
        if (!task.answerKey.correct.every((id) => known.has(id))) {
          fail("Poprawna odpowiedź nie istnieje wśród opcji");
        }
        if (new Set(task.answerKey.correct).size !== task.answerKey.correct.length) {
          fail("Powtórzone identyfikatory w kluczu");
        }
        break;
      }
      case "true_false": {
        const known = ids(task.content.statements);
        const given = task.answerKey.verdicts.map((v) => v.id);
        if (given.length !== known.size || !given.every((id) => known.has(id))) {
          fail("Klucz musi zawierać dokładnie jedną ocenę dla każdego stwierdzenia");
        }
        break;
      }
      case "matching": {
        const left = ids(task.content.left);
        const right = ids(task.content.right);
        const pairs = task.answerKey.pairs;
        if (!pairs.every((p) => left.has(p.left) && right.has(p.right))) {
          fail("Para wskazuje nieistniejący element");
        }
        if (new Set(pairs.map((p) => p.left)).size !== left.size) {
          fail("Każdy element lewej kolumny musi mieć dokładnie jedną parę");
        }
        break;
      }
      default:
        break;
    }
  });

export type TaskPayload = z.infer<typeof TaskPayloadSchema>;

/** Waliduje wiersz `tasks` (type + content + answer_key z bazy lub pliku JSON). */
export function parseTaskPayload(input: {
  type: string;
  content: unknown;
  answer_key: unknown;
}): TaskPayload {
  return TaskPayloadSchema.parse({
    type: input.type,
    content: input.content,
    answerKey: input.answer_key,
  });
}

/** Waliduje `answers.response` zgodnie z typem zadania. */
export function parseResponse<T extends TaskType>(
  type: T,
  response: unknown,
): z.infer<(typeof TASK_SCHEMAS)[T]["response"]> {
  return TASK_SCHEMAS[type].response.parse(response) as z.infer<
    (typeof TASK_SCHEMAS)[T]["response"]
  >;
}
