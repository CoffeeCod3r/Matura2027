import { ImportValidationError, type ImportIssue } from "./issues";
import type { ParsedCurriculum } from "./curriculum";
import type { ParsedLesson } from "./lessons";
import type { ParsedTask } from "./tasks";
import type { ParsedExam } from "./exams";

export type ContentBundle = {
  curricula: ParsedCurriculum[];
  lessons: ParsedLesson[];
  /** zadania razem z plikiem źródłowym (do czytelnych błędów) */
  tasks: { file: string; task: ParsedTask }[];
  exams?: ParsedExam[];
  /** pliki z content/assets (ścieżka względna → plik na dysku); undefined = nie sprawdzaj odwołań */
  assets?: { path: string; file: string }[];
};

/** Sprawdza spójność między plikami: referencje do działów i unikalność kluczy. */
export function crossValidate(bundle: ContentBundle): ImportIssue[] {
  const issues: ImportIssue[] = [];

  const topicRefs = new Set<string>();
  for (const { file, rows } of bundle.curricula) {
    for (const row of rows) topicRefs.add(`${file.subject}/${row.cke_code}`);
  }

  const slugs = new Map<string, string>();
  for (const lesson of bundle.lessons) {
    if (!topicRefs.has(lesson.topicRef)) {
      issues.push({
        file: lesson.content_path,
        message: `nieznany dział "${lesson.topicRef}"`,
      });
    }
    const other = slugs.get(lesson.slug);
    if (other) {
      issues.push({
        file: lesson.content_path,
        message: `slug "${lesson.slug}" jest już użyty w ${other}`,
      });
    }
    slugs.set(lesson.slug, lesson.content_path);
  }

  const ids = new Map<string, string>();
  for (const { file, task } of bundle.tasks) {
    if (!topicRefs.has(task.topicRef)) {
      issues.push({
        file: `${file} [${task.external_id}]`,
        message: `nieznany dział "${task.topicRef}"`,
      });
    }
    if (bundle.assets) {
      const known = new Set(bundle.assets.map((a) => a.path));
      for (const asset of task.payload.content.assets ?? []) {
        if (/^https?:\/\//i.test(asset.url)) continue;
        if (!known.has(asset.url)) {
          issues.push({
            file: `${file} [${task.external_id}]`,
            message: `brak pliku content/assets/${asset.url}`,
          });
        }
      }
    }
    const other = ids.get(task.external_id);
    if (other) {
      issues.push({
        file: `${file} [${task.external_id}]`,
        message: `id zadania powtórzone (też w ${other})`,
      });
    }
    ids.set(task.external_id, file);
  }

  const taskSubject = new Map(
    bundle.tasks.map(({ task }) => [task.external_id, task.topicRef.split("/")[0]]),
  );
  const assetPaths = bundle.assets ? new Set(bundle.assets.map((a) => a.path)) : null;
  const slugsSeen = new Set<string>();
  for (const exam of bundle.exams ?? []) {
    if (slugsSeen.has(exam.slug)) {
      issues.push({ file: exam.file, message: `id arkusza "${exam.slug}" powtórzone` });
    }
    slugsSeen.add(exam.slug);
    for (const t of exam.tasks) {
      const subject = taskSubject.get(t.externalId);
      if (!subject) {
        issues.push({ file: exam.file, message: `nieznane zadanie "${t.externalId}"` });
      } else if (subject !== exam.subject) {
        issues.push({
          file: exam.file,
          message: `zadanie "${t.externalId}" jest z przedmiotu "${subject}", a arkusz z "${exam.subject}"`,
        });
      }
    }
    if (assetPaths && exam.formula_sheet && !assetPaths.has(exam.formula_sheet)) {
      issues.push({
        file: exam.file,
        message: `brak pliku content/assets/${exam.formula_sheet}`,
      });
    }
  }

  const subjects = new Set<string>();
  for (const { file } of bundle.curricula) {
    if (subjects.has(file.subject)) {
      issues.push({
        file: `curriculum/${file.subject}.json`,
        message: "dwa pliki curriculum dla tego samego przedmiotu",
      });
    }
    subjects.add(file.subject);
  }

  return issues;
}

export function assertValid(issues: readonly ImportIssue[]): void {
  if (issues.length > 0) throw new ImportValidationError(issues);
}
