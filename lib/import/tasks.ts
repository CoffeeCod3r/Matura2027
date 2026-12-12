import { parseTaskPayload, type TaskPayload } from "../schemas";
import { TaskFileSchema, parseTopicRef, type TaskEntry } from "./schemas";
import { zodIssues, type ImportIssue } from "./issues";
import { SubjectSchema } from "../subjects";

export type ParsedTask = {
  external_id: string;
  topicRef: string;
  type: TaskEntry["type"];
  content: unknown;
  answer_key: unknown;
  max_points: number;
  difficulty: number | null;
  explanation: string | null;
  source: TaskEntry["source"];
  source_ref: string | null;
  published: boolean;
  payload: TaskPayload;
};

/** relPath: "<przedmiot>/<plik>.json" względem content/tasks. Plik to tablica zadań. */
export function parseTaskFile(
  relPath: string,
  json: unknown,
): { value: ParsedTask[]; issues: ImportIssue[] } {
  const folder = relPath.split("/").length === 2 ? relPath.split("/")[0] : undefined;
  const issues: ImportIssue[] = [];
  if (!folder || !SubjectSchema.safeParse(folder).success) {
    issues.push({
      file: relPath,
      message: "plik musi leżeć w content/tasks/<przedmiot>/<plik>.json",
    });
  }

  const file = TaskFileSchema.safeParse(json);
  if (!file.success)
    return { value: [], issues: [...issues, ...zodIssues(relPath, file.error)] };

  const value: ParsedTask[] = [];
  for (const entry of file.data) {
    const where = `${relPath} [${entry.id}]`;

    const topic = parseTopicRef(entry.topic);
    if (folder && topic.subject !== folder) {
      issues.push({
        file: where,
        message: `topic wskazuje przedmiot "${topic.subject}", a plik leży w "${folder}"`,
      });
    }

    const payload = (() => {
      try {
        return parseTaskPayload({
          type: entry.type,
          content: entry.content,
          answer_key: entry.answer_key,
        });
      } catch (error) {
        const zodError = error as {
          issues?: { path: (string | number)[]; message: string }[];
        };
        for (const issue of zodError.issues ?? [{ path: [], message: String(error) }]) {
          issues.push({
            file: where,
            message: `${issue.path.join(".")}: ${issue.message}`.replace(/^: /, ""),
          });
        }
        return null;
      }
    })();
    if (!payload) continue;

    value.push({
      external_id: entry.id,
      topicRef: entry.topic,
      type: entry.type,
      // zapisujemy wersję po walidacji (z uzupełnionymi wartościami domyślnymi)
      content: payload.content,
      answer_key: payload.answerKey,
      max_points: entry.max_points ?? 1,
      difficulty: entry.difficulty ?? null,
      explanation: entry.explanation ?? null,
      source: entry.source,
      source_ref: entry.source_ref ?? null,
      published: entry.published ?? true,
      payload,
    });
  }
  return { value, issues };
}
