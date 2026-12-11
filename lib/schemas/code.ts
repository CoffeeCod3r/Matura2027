import { z } from "zod";
import { baseContentShape } from "./common";

export const CodeLanguageSchema = z.enum([
  "python",
  "cpp",
  "java",
  "javascript",
  "csharp",
]);

/** Zadanie programistyczne (informatyka PR). */
export const CodeContentSchema = z.object({
  ...baseContentShape,
  language: CodeLanguageSchema,
  starterCode: z.string().optional(),
  /** Pliki danych pokazywane uczniowi (np. dane.txt). */
  files: z.array(z.object({ name: z.string().min(1), content: z.string() })).optional(),
});

export const CodeTestCaseSchema = z.object({
  input: z.string(),
  expectedOutput: z.string(),
  hidden: z.boolean().default(false),
});

export const CodeAnswerKeySchema = z.object({
  tests: z.array(CodeTestCaseSchema).min(1),
  referenceSolution: z.string().optional(),
  /** Ignoruj białe znaki na końcu linii przy porównaniu. */
  trimWhitespace: z.boolean().default(true),
});

export const CodeResponseSchema = z.object({
  code: z.string(),
  language: CodeLanguageSchema,
});

export type CodeContent = z.infer<typeof CodeContentSchema>;
export type CodeAnswerKey = z.infer<typeof CodeAnswerKeySchema>;
export type CodeResponse = z.infer<typeof CodeResponseSchema>;
