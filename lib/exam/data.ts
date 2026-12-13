import "server-only";
import { gradeTask } from "@/lib/grading";
import { TASK_SCHEMAS } from "@/lib/schemas";
import { recalcScore, recordOutcome, toLoadedTask, type Db } from "@/lib/tests/data";

/** Tolerancja na ostatni autozapis po upływie czasu (zgodna z triggerem w bazie). */
export const GRACE_MS = 15_000;

/** Czas serwera bazy danych — źródło prawdy dla deadline_at. */
export async function serverNow(db: Db): Promise<Date> {
  const { data } = await db.rpc("server_time");
  return data ? new Date(data) : new Date();
}

/**
 * Kończy egzamin: ocenia automatycznie odpowiedzi zamknięte/krótkie, liczy wynik,
 * ustawia submitted_at (przy przekroczeniu czasu — dokładnie na deadline_at).
 * Idempotentne.
 */
export async function finalizeExam(db: Db, attemptId: string): Promise<{ ok: boolean }> {
  const { data: attempt } = await db
    .from("attempts")
    .select("id, mode, submitted_at, deadline_at, task_ids")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt || attempt.mode !== "exam") return { ok: false };
  if (attempt.submitted_at) return { ok: true };

  const now = await serverNow(db);

  const [{ data: answers }, { data: rows }] = await Promise.all([
    db.from("answers").select("id, task_id, response").eq("attempt_id", attemptId),
    db
      .from("tasks")
      .select("id, type, content, answer_key, max_points, explanation")
      .in("id", attempt.task_ids),
  ]);
  const tasks = new Map((rows ?? []).map((r) => [r.id, toLoadedTask(r)]));

  for (const answer of answers ?? []) {
    const task = tasks.get(answer.task_id);
    if (!task) continue;
    const response = TASK_SCHEMAS[task.payload.type].response.safeParse(answer.response);
    if (!response.success) continue;
    const grade = gradeTask(task.payload, response.data, task.maxPoints);
    if (grade.kind !== "auto") continue;
    await db
      .from("answers")
      .update({ points: grade.points, graded_by: "auto" })
      .eq("id", answer.id);
    await recordOutcome(db, task.id, answer.id, grade.points, task.maxPoints);
  }

  const deadline = attempt.deadline_at ? new Date(attempt.deadline_at) : now;
  const submittedAt = now > deadline ? deadline : now;
  const score = await recalcScore(db, attemptId);
  const { error } = await db
    .from("attempts")
    .update({ submitted_at: submittedAt.toISOString(), score })
    .eq("id", attemptId)
    .is("submitted_at", null);
  return { ok: !error };
}

/** Jeżeli czas minął (z tolerancją), automatycznie oddaje arkusz. Zwraca true, gdy próba jest zakończona. */
export async function finalizeIfExpired(
  db: Db,
  attempt: { id: string; submitted_at: string | null; deadline_at: string | null },
): Promise<boolean> {
  if (attempt.submitted_at) return true;
  if (!attempt.deadline_at) return false;
  const now = await serverNow(db);
  if (now.getTime() < new Date(attempt.deadline_at).getTime() + GRACE_MS) return false;
  return (await finalizeExam(db, attempt.id)).ok;
}
