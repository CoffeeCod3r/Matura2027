"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { TASK_SCHEMAS, TaskTypeSchema } from "@/lib/schemas";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { GRACE_MS, finalizeExam, serverNow } from "./data";

type Fail = { ok: false; message: string };
const fail = (message: string): Fail => ({ ok: false, message });

/** „Rozpoczynam”: baza ustawia started_at i deadline_at; powtórne wywołanie wznawia próbę. */
export async function startExam(formData: FormData): Promise<void> {
  const sheetId = z.uuid().safeParse(formData.get("sheetId"));
  if (!sheetId.success) redirect("/egzaminy");
  const db = await createClient();
  const { data, error } = await db.rpc("start_exam", { p_sheet_id: sheetId.data! });
  if (error || !data) redirect(`/egzaminy/${sheetId.data}?komunikat=blad`);
  redirect(`/egzaminy/podejscie/${data}`);
}

const ProgressSchema = z.object({
  attemptId: z.uuid(),
  answers: z
    .record(
      z.uuid(),
      z.object({
        response: z.unknown(),
        timeSpentS: z.number().int().min(0).max(86_400),
      }),
    )
    .default({}),
  marked: z.array(z.uuid()).max(100).optional(),
});

export type ProgressResult =
  { ok: true; serverNow: string; deadlineAt: string; expired: boolean } | Fail;

async function persist(input: unknown): Promise<ProgressResult> {
  const parsed = ProgressSchema.safeParse(input);
  if (!parsed.success) return fail("Nieprawidłowe dane zapisu.");
  const { attemptId, answers, marked } = parsed.data;

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, mode, task_ids, submitted_at, deadline_at, config")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt || attempt.mode !== "exam" || !attempt.deadline_at)
    return fail("Nie znaleziono egzaminu.");

  const now = await serverNow(db);
  const deadline = new Date(attempt.deadline_at);
  const base = {
    serverNow: now.toISOString(),
    deadlineAt: attempt.deadline_at,
    expired: now >= deadline,
  };
  if (attempt.submitted_at) return { ok: true, ...base, expired: true };
  if (now.getTime() > deadline.getTime() + GRACE_MS)
    return { ok: true, ...base, expired: true };

  const ids = Object.keys(answers);
  if (ids.some((id) => !attempt.task_ids.includes(id)))
    return fail("Zadanie nie należy do arkusza.");

  if (ids.length > 0) {
    const [{ data: tasks }, { data: existing }] = await Promise.all([
      db.from("tasks").select("id, type").in("id", ids),
      db
        .from("answers")
        .select("task_id, time_spent_s")
        .eq("attempt_id", attemptId)
        .in("task_id", ids),
    ]);
    const type = new Map(
      (tasks ?? []).map((t) => [t.id, TaskTypeSchema.safeParse(t.type)]),
    );
    const prevTime = new Map((existing ?? []).map((a) => [a.task_id, a.time_spent_s]));

    const rows: {
      attempt_id: string;
      task_id: string;
      response: NonNullable<Json>;
      time_spent_s: number;
      answered_at: string;
    }[] = [];
    for (const id of ids) {
      const t = type.get(id);
      if (!t?.success) return fail("Nie udało się wczytać zadania.");
      const response = TASK_SCHEMAS[t.data].response.safeParse(answers[id]!.response);
      if (!response.success) return fail("Odpowiedź ma nieprawidłowy format.");
      rows.push({
        attempt_id: attemptId,
        task_id: id,
        response: response.data as NonNullable<Json>,
        time_spent_s: Math.max(answers[id]!.timeSpentS, prevTime.get(id) ?? 0),
        answered_at: now.toISOString(),
      });
    }
    const { error } = await db
      .from("answers")
      .upsert(rows, { onConflict: "attempt_id,task_id" });
    if (error) return fail("Nie udało się zapisać odpowiedzi.");
  }

  if (marked) {
    const config =
      typeof attempt.config === "object" &&
      attempt.config &&
      !Array.isArray(attempt.config)
        ? attempt.config
        : {};
    const { error } = await db
      .from("attempts")
      .update({
        config: {
          ...config,
          marked: marked.filter((id) => attempt.task_ids.includes(id)),
        },
      })
      .eq("id", attemptId);
    if (error) return fail("Nie udało się zapisać oznaczeń.");
  }
  return { ok: true, ...base };
}

/** Autozapis (co 5 s) — czas i dozwolone okno zapisu rozstrzyga baza. */
export async function saveExamProgress(input: unknown): Promise<ProgressResult> {
  return persist(input);
}

/** Oddanie arkusza (ręczne lub automatyczne po czasie): zapis ostatnich zmian + ocena. */
export async function submitExam(input: unknown): Promise<{ ok: true } | Fail> {
  const saved = await persist(input);
  if (!saved.ok) return saved;
  const attemptId = (input as { attemptId: string }).attemptId;
  const db = await createClient();
  const result = await finalizeExam(db, attemptId);
  return result.ok ? { ok: true } : fail("Nie udało się oddać arkusza.");
}
