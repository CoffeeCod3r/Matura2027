import { z } from "zod";
import { SubjectSchema, type Subject } from "../subjects";
import { TaskSourceSchema, TaskTypeSchema } from "../schemas";

/** Kod działu/wymagania: cyfry, litery, kropki i myślniki (bez ukośnika — jest separatorem w referencji). */
export const CkeCodeSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9.-]*$/,
    "Kod może zawierać tylko litery, cyfry, '.' i '-'",
  );

export type CurriculumNode = {
  cke_code: string;
  title: string;
  description?: string;
  /** true = nie jestem pewien kodu/sformułowania, sprawdź z informatorem CKE. */
  verify?: boolean;
  children?: CurriculumNode[];
};

export const CurriculumNodeSchema: z.ZodType<CurriculumNode> = z.lazy(() =>
  z.object({
    cke_code: CkeCodeSchema,
    title: z.string().trim().min(1),
    description: z.string().optional(),
    verify: z.boolean().optional(),
    children: z.array(CurriculumNodeSchema).optional(),
  }),
);

/** content/curriculum/<przedmiot>.json */
export const CurriculumFileSchema = z.object({
  subject: SubjectSchema,
  version: z.number().int().positive(),
  source: z.string().min(1),
  nodes: z.array(CurriculumNodeSchema).min(1),
});
export type CurriculumFile = z.infer<typeof CurriculumFileSchema>;

/** Referencja do działu: "<przedmiot>/<cke_code>", np. "matematyka-pp/4.3". */
export const TopicRefSchema = z
  .string()
  .regex(
    /^[a-z0-9-]+\/[A-Za-z0-9][A-Za-z0-9.-]*$/,
    "Oczekiwano formatu 'przedmiot/kod', np. matematyka-pp/4.3",
  );

export function parseTopicRef(ref: string): { subject: Subject; code: string } {
  const [subject, code] = ref.split("/") as [string, string];
  return { subject: SubjectSchema.parse(subject), code };
}

/** Frontmatter lekcji MDX. */
export const LessonFrontmatterSchema = z.object({
  topic: TopicRefSchema,
  title: z.string().trim().min(1),
  est_minutes: z.number().int().positive().optional(),
  position: z.number().int().nonnegative().optional(),
  published: z.boolean().optional(),
});
export type LessonFrontmatter = z.infer<typeof LessonFrontmatterSchema>;

/** Jeden wpis w content/tasks/<przedmiot>/*.json (plik = tablica wpisów). */
export const TaskEntrySchema = z.object({
  /** Stabilny identyfikator — klucz idempotentnego importu (tasks.external_id). */
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{2,79}$/, "id: małe litery, cyfry i '-', 3–80 znaków"),
  topic: TopicRefSchema,
  type: TaskTypeSchema,
  content: z.unknown(),
  answer_key: z.unknown(),
  max_points: z.number().positive().max(50).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  explanation: z.string().optional(),
  source: TaskSourceSchema.default("own"),
  source_ref: z.string().optional(),
  published: z.boolean().optional(),
});
export type TaskEntry = z.infer<typeof TaskEntrySchema>;

export const TaskFileSchema = z.array(TaskEntrySchema).min(1);
