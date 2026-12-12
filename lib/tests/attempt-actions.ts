"use server";

import { z } from "zod";
import {
  gradeTask,
  buildSelfGradeScheme,
  scoreSelfGrade,
  SelfGradeError,
  SelfGradeSelectionSchema,
} from "@/lib/grading";
import { TASK_SCHEMAS } from "@/lib/schemas";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { parseAttemptConfig } from "./config";
import { buildReview, loadTask, recalcScore, recordOutcome } from "./data";
import type { ReviewData } from "@/lib/tasks/review";

export type ActionResult<T = object> =
  ({ ok: true } & T) | { ok: false; message: string };

const fail = (message: string) => ({ ok: false as const, message });

const SubmitSchema = z.object({
  attemptId: z.uuid(),
  taskId: z.uuid(),
  response: z.unknown(),
  timeSpentS: z.number().int().min(0).max(86_400),
});

/**
 * Zapisuje odpowiedź i (dla zamkniętych/krótkich) ocenia ją po stronie serwera.
 * W trybie nauki zwraca ReviewData (klucz + wyjaśnienie); w trybie egzaminu nie ujawnia klucza.
 */
export async function submitAnswer(
  input: unknown,
): Promise<ActionResult<{ review: ReviewData | null }>> {
  const parsed = SubmitSchema.safeParse(input);
  if (!parsed.success) return fail("Nieprawidłowe dane odpowiedzi.");
  const { attemptId, taskId, timeSpentS } = parsed.data;

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, mode, task_ids, submitted_at, config")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt || attempt.mode !== "topic_test") return fail("Nie znaleziono testu.");
  if (attempt.submitted_at) return fail("Ten test został już zakończony.");
  if (!attempt.task_ids.includes(taskId)) return fail("To zadanie nie należy do testu.");

  const task = await loadTask(db, taskId);
  if (!task) return fail("Nie udało się wczytać zadania.");

  const response = TASK_SCHEMAS[task.payload.type].response.safeParse(
    parsed.data.response,
  );
  if (!response.success) return fail("Odpowiedź ma nieprawidłowy format.");

  const grade = gradeTask(task.payload, response.data, task.maxPoints);
  const points = grade.kind === "auto" ? grade.points : null;
  const gradedBy = grade.kind === "auto" ? ("auto" as const) : null;

  const { data: answer, error } = await db
    .from("answers")
    .upsert(
      {
        attempt_id: attemptId,
        task_id: taskId,
        response: response.data as NonNullable<Json>,
        points,
        graded_by: gradedBy,
        time_spent_s: timeSpentS,
        answered_at: new Date().toISOString(),
      },
      { onConflict: "attempt_id,task_id" },
    )
    .select("id")
    .single();
  if (error || !answer) return fail("Nie udało się zapisać odpowiedzi.");

  if (points !== null) await recordOutcome(db, taskId, answer.id, points, task.maxPoints);

  const learn = parseAttemptConfig(attempt.config).feedback === "learn";
  return {
    ok: true,
    review: learn ? buildReview(task, response.data, { points, gradedBy }) : null,
  };
}

const SelfGradeInputSchema = z.object({
  attemptId: z.uuid(),
  taskId: z.uuid(),
  selection: SelfGradeSelectionSchema,
});

/** Zapisuje punkty przyznane samodzielnie wg schematu (także zmianę oceny automatycznej zadania krótkiego). */
export async function saveSelfGrade(
  input: unknown,
): Promise<ActionResult<{ review: ReviewData }>> {
  const parsed = SelfGradeInputSchema.safeParse(input);
  if (!parsed.success) return fail("Nieprawidłowe dane oceny.");
  const { attemptId, taskId, selection } = parsed.data;

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, mode, submitted_at")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt) return fail("Nie znaleziono testu.");
  // w trakcie egzaminu nie ujawniamy klucza (odpowiedź zawiera schemat punktowania)
  if (attempt.mode === "exam" && !attempt.submitted_at)
    return fail("Egzamin jeszcze trwa.");

  const { data: answer } = await db
    .from("answers")
    .select("id, response")
    .eq("attempt_id", attemptId)
    .eq("task_id", taskId)
    .maybeSingle();
  if (!answer) return fail("Najpierw zapisz odpowiedź na to zadanie.");

  const task = await loadTask(db, taskId);
  if (!task) return fail("Nie udało się wczytać zadania.");

  const scheme = buildSelfGradeScheme(task.payload, task.maxPoints);
  if (!scheme) return fail("To zadanie jest oceniane automatycznie.");

  let points: number;
  try {
    points = scoreSelfGrade(scheme, selection);
  } catch (error) {
    if (error instanceof SelfGradeError) return fail(error.message);
    throw error;
  }

  const { error } = await db
    .from("answers")
    .update({ points, graded_by: "self" })
    .eq("id", answer.id);
  if (error) return fail("Nie udało się zapisać oceny.");

  await recordOutcome(db, taskId, answer.id, points, task.maxPoints);
  if (attempt.submitted_at) await recalcScore(db, attemptId);

  return {
    ok: true,
    review: buildReview(task, answer.response, { points, gradedBy: "self" }),
  };
}

/** Kończy próbę: ustawia submitted_at i wynik (suma ocenionych odpowiedzi). */
export async function finishAttempt(attemptId: unknown): Promise<ActionResult> {
  const id = z.uuid().safeParse(attemptId);
  if (!id.success) return fail("Nieprawidłowy identyfikator testu.");

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, mode, submitted_at")
    .eq("id", id.data)
    .maybeSingle();
  if (!attempt || attempt.mode !== "topic_test") return fail("Nie znaleziono testu.");
  if (attempt.submitted_at) return { ok: true };

  const score = await recalcScore(db, id.data);
  const { error } = await db
    .from("attempts")
    .update({ submitted_at: new Date().toISOString(), score })
    .eq("id", id.data);
  return error ? fail("Nie udało się zakończyć testu.") : { ok: true };
}
