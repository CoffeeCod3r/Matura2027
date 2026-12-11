import { z } from "zod";
import { baseContentShape } from "./common";

/** Zadanie SQL (informatyka PR): zapytanie do podanego schematu i danych. */
export const SqlContentSchema = z.object({
  ...baseContentShape,
  dialect: z.enum(["sqlite", "postgresql"]).default("sqlite"),
  /** DDL + INSERT-y tworzące bazę do ćwiczenia. */
  setupSql: z.string().min(1),
});

const CellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const SqlResultSchema = z.object({
  columns: z.array(z.string().min(1)).min(1),
  rows: z.array(z.array(CellSchema)),
});

export const SqlAnswerKeySchema = z.object({
  expectedResult: SqlResultSchema,
  orderMatters: z.boolean().default(false),
  referenceQuery: z.string().optional(),
});

export const SqlResponseSchema = z.object({ query: z.string() });

export type SqlContent = z.infer<typeof SqlContentSchema>;
export type SqlAnswerKey = z.infer<typeof SqlAnswerKeySchema>;
export type SqlResponse = z.infer<typeof SqlResponseSchema>;
