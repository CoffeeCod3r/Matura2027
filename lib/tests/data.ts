import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildSelfGradeScheme, gradeTask, isMistake } from "@/lib/grading";
import { parseTaskPayload, type TaskPayload } from "@/lib/schemas";
import type { ReviewData } from "@/lib/tasks/review";

export type Db = SupabaseClient<Database>;

const PAGE = 1000;

/** PostgREST zwraca max ~1000 wierszy naraz — pobieramy stronami. */
export async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export type LoadedTask = {
  id: string;
  payload: TaskPayload;
  maxPoints: number;
  explanation: string | null;
};

type TaskRow = {
  id: string;
  type: string;
  content: unknown;
  answer_key: unknown;
  max_points: number | string;
  explanation: string | null;
};

/** Waliduje wiersz tasks (Zod). Null, gdy dane są niepoprawne. */
export function toLoadedTask(row: TaskRow): LoadedTask | null {
  try {
    return {
      id: row.id,
      payload: parseTaskPayload({
        type: row.type,
        content: row.content,
        answer_key: row.answer_key,
      }),
      maxPoints: Number(row.max_points),
      explanation: row.explanation,
    };
  } catch {
    return null;
  }
}

/** Czyta zadanie z bazy i waliduje content/answer_key. */
export async function loadTask(db: Db, taskId: string): Promise<LoadedTask | null> {
  const { data } = await db
    .from("tasks")
    .select("id, type, content, answer_key, max_points, explanation")
    .eq("id", taskId)
    .maybeSingle();
  return data ? toLoadedTask(data) : null;
}

export function buildReview(
  task: LoadedTask,
  response: unknown,
  stored: { points: number | null; gradedBy: ReviewData["gradedBy"] },
): ReviewData {
  const grade = gradeTask(task.payload, response, task.maxPoints);
  return {
    taskId: task.id,
    payload: task.payload,
    maxPoints: task.maxPoints,
    points: stored.points,
    gradedBy: stored.gradedBy,
    marks: grade.kind === "auto" ? grade.marks : {},
    explanation: task.explanation,
    selfGrade: buildSelfGradeScheme(task.payload, task.maxPoints),
  };
}

/** Zeszyt błędów: zapis przy niepełnym wyniku, zamknięcie wpisu przy pełnym. */
export async function recordOutcome(
  db: Db,
  taskId: string,
  answerId: string,
  points: number,
  maxPoints: number,
): Promise<void> {
  if (isMistake(points, maxPoints)) {
    await db.rpc("record_mistake", { p_task_id: taskId, p_answer_id: answerId });
  } else {
    await db.rpc("resolve_mistake", { p_task_id: taskId });
  }
}

/** Przelicza wynik próby z ocenionych odpowiedzi. */
export async function recalcScore(db: Db, attemptId: string): Promise<number> {
  const [{ data: answers }, { data: attempt }] = await Promise.all([
    db.from("answers").select("points").eq("attempt_id", attemptId),
    db.from("attempts").select("max_score").eq("id", attemptId).maybeSingle(),
  ]);
  const sum = (answers ?? []).reduce((acc, a) => acc + Number(a.points ?? 0), 0);
  const max =
    attempt?.max_score === null || attempt?.max_score === undefined
      ? sum
      : Number(attempt.max_score);
  const score = Math.round(Math.min(sum, max) * 100) / 100;
  await db.from("attempts").update({ score }).eq("id", attemptId);
  return score;
}
