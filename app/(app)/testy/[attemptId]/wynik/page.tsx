import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { ReviewWithGrade } from "@/components/tests/review-with-grade";
import { buttonVariants } from "@/components/ui/button";
import { TASK_SCHEMAS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { formatDuration, formatPoints } from "@/lib/text/format";
import { buildReview, toLoadedTask } from "@/lib/tests/data";
import type { TaskResponse } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Wynik testu" };

async function Result({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const parsed = z.uuid().safeParse((await params).attemptId);
  if (!parsed.success) notFound();

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, task_ids, submitted_at, score, max_score, started_at")
    .eq("id", parsed.data)
    .maybeSingle();
  if (!attempt) notFound();
  if (!attempt.submitted_at) redirect(`/testy/${attempt.id}`);

  const [{ data: rows }, { data: answers }, { data: mistakes }] = await Promise.all([
    db
      .from("tasks")
      .select("id, type, content, answer_key, max_points, explanation")
      .in("id", attempt.task_ids),
    db
      .from("answers")
      .select("task_id, response, points, graded_by, time_spent_s")
      .eq("attempt_id", attempt.id),
    db
      .from("mistakes")
      .select("task_id")
      .in("task_id", attempt.task_ids)
      .eq("resolved", false),
  ]);

  const taskById = new Map((rows ?? []).map((r) => [r.id, r]));
  const answerById = new Map((answers ?? []).map((a) => [a.task_id, a]));
  const open = new Set((mistakes ?? []).map((m) => m.task_id));

  const items = attempt.task_ids.flatMap((id, i) => {
    const row = taskById.get(id);
    const task = row ? toLoadedTask(row) : null;
    const answer = answerById.get(id);
    if (!task || !answer) return [];
    const response = TASK_SCHEMAS[task.payload.type].response.safeParse(answer.response);
    if (!response.success) return [];
    return [
      {
        id,
        number: i + 1,
        seconds: answer.time_spent_s ?? 0,
        response: response.data as TaskResponse,
        review: buildReview(task, response.data, {
          points: answer.points === null ? null : Number(answer.points),
          gradedBy: answer.graded_by,
        }),
      },
    ];
  });

  const skipped = attempt.task_ids.length - items.length;
  const pending = items.filter((x) => x.review.points === null).length;
  const totalTime = items.reduce((s, x) => s + x.seconds, 0);
  const score = Number(attempt.score ?? 0);
  const max = Number(attempt.max_score ?? 0);
  const pct = max > 0 ? Math.round((score / max) * 100) : 0;

  return (
    <>
      <PageHeader title="Wynik testu" />
      <section className="mb-8 grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-3">
        <div>
          <p className="text-sm text-muted-foreground">Wynik</p>
          <p className="text-3xl font-bold">
            {formatPoints(score)} / {formatPoints(max)} pkt
          </p>
          <p className="text-sm text-muted-foreground">{pct}%</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Czas</p>
          <p className="text-xl font-semibold">{formatDuration(totalTime)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Do zeszytu błędów</p>
          <p className="text-xl font-semibold">
            {items.filter((x) => open.has(x.id)).length}
          </p>
        </div>
      </section>

      {pending > 0 ? (
        <p role="status" className="mb-6 rounded-md bg-amber-500/15 px-3 py-2 text-sm">
          {pending} {pending === 1 ? "zadanie czeka" : "zadań czeka"} na samoocenę — oceń
          je poniżej, wynik zaktualizuje się automatycznie.
        </p>
      ) : null}
      {skipped > 0 ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Pominięte zadania: {skipped} (0 pkt).
        </p>
      ) : null}

      <div className="space-y-10">
        {items.map((item) => (
          <div key={item.id} className="space-y-2 border-t border-border pt-6">
            <p className="text-xs text-muted-foreground">
              Czas: {formatDuration(item.seconds)}
              {open.has(item.id) ? " · dodano do zeszytu błędów" : ""}
            </p>
            <ReviewWithGrade
              attemptId={attempt.id}
              review={item.review}
              response={item.response}
              title={`Zadanie ${item.number}`}
            />
          </div>
        ))}
      </div>

      <div className="mt-10 flex gap-3">
        <Link href="/testy" className={cn(buttonVariants({ size: "lg" }))}>
          Nowy test
        </Link>
        <Link
          href="/mapa-wymagan"
          className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
        >
          Mapa wymagań
        </Link>
      </div>
    </>
  );
}

export default function ResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Result params={params} />
    </Suspense>
  );
}
