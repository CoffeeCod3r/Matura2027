import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ExamRunner, type ExamTask } from "@/components/exam/exam-runner";
import { parseAids } from "@/lib/exam/aids";
import { finalizeIfExpired, serverNow } from "@/lib/exam/data";
import { getPublicEnv } from "@/lib/env";
import { TASK_SCHEMAS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { resolveAssetUrl } from "@/lib/tasks/assets";
import { toRenderable } from "@/lib/tasks/types";
import { toLoadedTask } from "@/lib/tests/data";

export const metadata: Metadata = { title: "Egzamin" };

async function Exam({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const id = z.uuid().safeParse((await params).attemptId);
  if (!id.success) notFound();

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select(
      "id, mode, task_ids, exam_sheet_id, started_at, deadline_at, submitted_at, config, subjects(name, level)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (
    !attempt ||
    attempt.mode !== "exam" ||
    !attempt.deadline_at ||
    !attempt.exam_sheet_id
  )
    notFound();

  // czas minął (np. zamknięta karta) → oddaj automatycznie i pokaż wynik
  if (await finalizeIfExpired(db, attempt))
    redirect(`/egzaminy/podejscie/${attempt.id}/wynik`);

  const [{ data: sheet }, { data: sheetTasks }, { data: rows }, { data: answers }, now] =
    await Promise.all([
      db
        .from("exam_sheets")
        .select("title, aids, formula_sheet")
        .eq("id", attempt.exam_sheet_id)
        .maybeSingle(),
      db
        .from("exam_sheet_tasks")
        .select("task_id, part")
        .eq("sheet_id", attempt.exam_sheet_id),
      db
        .from("tasks")
        .select("id, type, content, answer_key, max_points, explanation")
        .in("id", attempt.task_ids),
      db
        .from("answers")
        .select("task_id, response, time_spent_s")
        .eq("attempt_id", attempt.id),
      serverNow(db),
    ]);
  if (!sheet) notFound();

  // klucz odpowiedzi jest tu walidowany, ale do klienta trafia wyłącznie content
  const part = new Map((sheetTasks ?? []).map((t) => [t.task_id, t.part]));
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  const tasks: ExamTask[] = attempt.task_ids.flatMap((taskId) => {
    const row = byId.get(taskId);
    const loaded = row ? toLoadedTask(row) : null;
    return loaded
      ? [
          {
            ...toRenderable(loaded.id, loaded.payload, loaded.maxPoints),
            part: part.get(taskId) ?? null,
          },
        ]
      : [];
  });
  if (tasks.length === 0) notFound();

  const saved: Record<string, { response: unknown; timeSpentS: number }> = {};
  for (const a of answers ?? []) {
    const task = tasks.find((t) => t.id === a.task_id);
    if (!task) continue;
    const response = TASK_SCHEMAS[task.type].response.safeParse(a.response);
    if (response.success)
      saved[a.task_id] = { response: response.data, timeSpentS: a.time_spent_s };
  }

  const config =
    attempt.config && typeof attempt.config === "object" && !Array.isArray(attempt.config)
      ? attempt.config
      : {};
  const marked = z.array(z.string()).safeParse((config as { marked?: unknown }).marked);

  const formula = sheet.formula_sheet
    ? resolveAssetUrl(sheet.formula_sheet, getPublicEnv().NEXT_PUBLIC_SUPABASE_URL)
    : null;

  return (
    <ExamRunner
      attemptId={attempt.id}
      title={sheet.title}
      subjectLabel={`${attempt.subjects?.name ?? ""} ${attempt.subjects?.level ?? ""}`.trim()}
      tasks={tasks}
      saved={saved}
      marked={marked.success ? marked.data : []}
      deadlineAt={attempt.deadline_at}
      serverNow={now.toISOString()}
      aids={parseAids(sheet.aids)}
      formulaSheetUrl={formula}
    />
  );
}

export default function Page({ params }: { params: Promise<{ attemptId: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Ładowanie egzaminu…</p>}>
      <Exam params={params} />
    </Suspense>
  );
}
