import { z } from "zod";
import { AidSchema } from "../exam/aids";
import { EXAM_SCHEDULE } from "../config/exam-schedule";
import { SubjectSchema, type Subject } from "../subjects";
import { TaskSourceSchema } from "../schemas";
import { zodIssues, type ImportIssue } from "./issues";

const SlugSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/, "Dozwolone: małe litery, cyfry i '-'");

const ExamTaskRefSchema = z.union([
  z
    .string()
    .min(1)
    .transform((task) => ({ task, part: undefined as string | undefined })),
  z.object({ task: z.string().min(1), part: z.string().trim().min(1).optional() }),
]);

/** content/exams/<przedmiot>/<plik>.json — jeden arkusz. */
export const ExamFileSchema = z.object({
  id: SlugSchema,
  title: z.string().trim().min(1),
  year: z.number().int().min(2000).max(2100).optional(),
  session: z.string().trim().min(1).optional(),
  /** domyślnie czas z lib/config/exam-schedule.ts */
  duration_min: z.number().int().positive().optional(),
  source: TaskSourceSchema.default("own"),
  source_ref: z.string().optional(),
  published: z.boolean().default(true),
  instructions: z.string().trim().min(1).optional(),
  aids: z.array(AidSchema).default([]),
  /** ścieżka względem content/assets (PDF lub obraz), np. "matematyka-pp/karta-wzorow.svg" */
  formula_sheet: z.string().min(1).optional(),
  tasks: z.array(ExamTaskRefSchema).min(1),
});

export type ParsedExam = {
  file: string;
  subject: Subject;
  slug: string;
  title: string;
  year: number | null;
  session: string | null;
  duration_min: number;
  source: z.infer<typeof TaskSourceSchema>;
  source_ref: string | null;
  published: boolean;
  instructions: string | null;
  aids: string[];
  formula_sheet: string | null;
  tasks: { externalId: string; part: string | null }[];
};

/** relPath: "<przedmiot>/<plik>.json" względem content/exams. */
export function parseExamFile(
  relPath: string,
  json: unknown,
): { value: ParsedExam | null; issues: ImportIssue[] } {
  const folder = relPath.split("/").length === 2 ? relPath.split("/")[0] : undefined;
  const subject = SubjectSchema.safeParse(folder);
  if (!subject.success) {
    return {
      value: null,
      issues: [
        {
          file: relPath,
          message: "plik musi leżeć w content/exams/<przedmiot>/<plik>.json",
        },
      ],
    };
  }
  const parsed = ExamFileSchema.safeParse(json);
  if (!parsed.success) return { value: null, issues: zodIssues(relPath, parsed.error) };

  const e = parsed.data;
  const issues: ImportIssue[] = [];
  const ids = e.tasks.map((t) => t.task);
  if (new Set(ids).size !== ids.length) {
    issues.push({
      file: relPath,
      message: "to samo zadanie występuje w arkuszu więcej niż raz",
    });
  }
  if (e.aids.includes("karta-wzorow") && !e.formula_sheet) {
    issues.push({
      file: relPath,
      message: 'aids zawiera "karta-wzorow", ale brak pola formula_sheet',
    });
  }
  return {
    issues,
    value: {
      file: relPath,
      subject: subject.data,
      slug: e.id,
      title: e.title,
      year: e.year ?? null,
      session: e.session ?? null,
      duration_min: e.duration_min ?? EXAM_SCHEDULE[subject.data].durationMin,
      source: e.source,
      source_ref: e.source_ref ?? null,
      published: e.published,
      instructions: e.instructions ?? null,
      aids: e.aids,
      formula_sheet: e.formula_sheet ?? null,
      tasks: e.tasks.map((t) => ({ externalId: t.task, part: t.part ?? null })),
    },
  };
}
