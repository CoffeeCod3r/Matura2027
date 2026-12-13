import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { ReviewWithGrade } from "@/components/tests/review-with-grade";
import { buttonVariants } from "@/components/ui/button";
import { finalizeIfExpired } from "@/lib/exam/data";
import {
  compareWithPrevious,
  passThreshold,
  summarizeExam,
  type PreviousAttempt,
} from "@/lib/exam/results";
import { TASK_SCHEMAS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { emptyResponse } from "@/lib/tasks/response";
import { toRenderable, type TaskResponse } from "@/lib/tasks/types";
import { formatDuration, formatPoints } from "@/lib/text/format";
import { buildReview, toLoadedTask } from "@/lib/tests/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Wynik egzaminu" };

async function Result({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const id = z.uuid().safeParse((await params).attemptId);
  if (!id.success) notFound();

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select(
      "id, mode, task_ids, exam_sheet_id, started_at, deadline_at, submitted_at, subjects(name, level)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (!attempt || attempt.mode !== "exam" || !attempt.exam_sheet_id) notFound();
  if (!(await finalizeIfExpired(db, attempt)) && !attempt.submitted_at) {
    redirect(`/egzaminy/podejscie/${attempt.id}`);
  }

  const [
    { data: fresh },
    { data: sheet },
    { data: rows },
    { data: answers },
    { data: others },
  ] = await Promise.all([
    db
      .from("attempts")
      .select("submitted_at, score, max_score")
      .eq("id", attempt.id)
      .single(),
    db
      .from("exam_sheets")
      .select("title, duration_min")
      .eq("id", attempt.exam_sheet_id)
      .maybeSingle(),
    db
      .from("tasks")
      .select(
        "id, type, content, answer_key, max_points, explanation, topics(id, cke_code, title)",
      )
      .in("id", attempt.task_ids),
    db
      .from("answers")
      .select("task_id, response, points, graded_by, time_spent_s")
      .eq("attempt_id", attempt.id),
    db
      .from("attempts")
      .select("id, started_at, submitted_at, score, max_score")
      .eq("mode", "exam")
      .eq("exam_sheet_id", attempt.exam_sheet_id)
      .neq("id", attempt.id)
      .not("submitted_at", "is", null),
  ]);
  if (!fresh?.submitted_at) redirect(`/egzaminy/podejscie/${attempt.id}`);

  const rowById = new Map((rows ?? []).map((r) => [r.id, r]));
  const answerById = new Map((answers ?? []).map((a) => [a.task_id, a]));

  const ordered = attempt.task_ids.flatMap((taskId, i) => {
    const row = rowById.get(taskId);
    const task = row ? toLoadedTask(row) : null;
    if (!row || !task) return [];
    return [{ n: i + 1, row, task, answer: answerById.get(taskId) }];
  });

  const summary = summarizeExam(
    ordered.map(({ row, task }) => ({
      id: task.id,
      topicId: row.topics?.id ?? "?",
      topicLabel: row.topics
        ? `${row.topics.cke_code} ${row.topics.title}`
        : "Bez działu",
      maxPoints: task.maxPoints,
    })),
    ordered.flatMap(({ task, answer }) =>
      answer
        ? [
            {
              taskId: task.id,
              points: answer.points === null ? null : Number(answer.points),
              timeSpentS: answer.time_spent_s,
            },
          ]
        : [],
    ),
  );

  const level = attempt.subjects?.level ?? "PP";
  const threshold = passThreshold(level);
  const startedMs = new Date(attempt.started_at).getTime();
  const usedS = Math.round((new Date(fresh.submitted_at).getTime() - startedMs) / 1000);
  const autoSubmitted =
    attempt.deadline_at !== null &&
    new Date(fresh.submitted_at).getTime() >= new Date(attempt.deadline_at).getTime();

  const previous: PreviousAttempt[] = (others ?? []).map((o) => ({
    id: o.id,
    submittedAt: o.submitted_at!,
    pct: summarizePct(Number(o.score ?? 0), Number(o.max_score ?? 0)),
    seconds: Math.round(
      (new Date(o.submitted_at!).getTime() - new Date(o.started_at).getTime()) / 1000,
    ),
  }));
  const comparison = compareWithPrevious(summary.pct, previous);

  const cards = ordered.map(({ n, task, answer }) => {
    const parsed = answer
      ? TASK_SCHEMAS[task.payload.type].response.safeParse(answer.response)
      : null;
    const renderable = toRenderable(task.id, task.payload, task.maxPoints);
    const response = (
      parsed?.success ? parsed.data : emptyResponse(renderable)
    ) as TaskResponse;
    const review = buildReview(task, response, {
      points: answer ? (answer.points === null ? null : Number(answer.points)) : 0,
      gradedBy: answer?.graded_by ?? null,
    });
    if (!answer) review.selfGrade = null; // brak odpowiedzi = 0 pkt, nie ma czego oceniać
    return {
      n,
      id: task.id,
      review,
      response,
      seconds: answer?.time_spent_s ?? 0,
      answered: Boolean(answer),
    };
  });
  const queue = cards.filter((c) => c.answered && c.review.points === null);
  const passed = threshold !== null && summary.pct >= threshold;

  return (
    <>
      <PageHeader title="Wynik egzaminu" description={sheet?.title} />

      {autoSubmitted ? (
        <p role="status" className="mb-4 rounded-md bg-amber-500/15 px-3 py-2 text-sm">
          Czas minął — arkusz został oddany automatycznie.
        </p>
      ) : null}

      <section
        aria-label="Podsumowanie"
        className="mb-8 grid gap-5 rounded-xl border border-border bg-card p-5 sm:grid-cols-4"
      >
        <div>
          <p className="text-sm text-muted-foreground">Punkty</p>
          <p className="text-3xl font-bold" data-testid="score">
            {formatPoints(summary.points)} / {formatPoints(summary.maxPoints)}
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Wynik procentowy</p>
          <p className="text-3xl font-bold" data-testid="score-pct">
            {summary.pct}%
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">
            {threshold ? `Próg zdawalności (${threshold}%)` : "Próg zdawalności"}
          </p>
          {threshold === null ? (
            <p className="text-sm font-medium">Brak progu na poziomie rozszerzonym</p>
          ) : (
            <p
              className={cn(
                "inline-flex items-center gap-1.5 text-lg font-semibold",
                passed ? "text-green-600 dark:text-green-400" : "text-red-500",
              )}
              data-testid="pass-status"
            >
              {passed ? (
                <CheckCircle2 className="size-5" aria-hidden />
              ) : (
                <CircleAlert className="size-5" aria-hidden />
              )}
              {passed ? "Osiągnięty" : "Nieosiągnięty"}
            </p>
          )}
          {summary.pending > 0 ? (
            <p className="text-xs text-muted-foreground">
              wynik wstępny — czekają oceny otwartych
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Czas</p>
          <p className="text-xl font-semibold">
            {formatDuration(usedS)}{" "}
            <span className="text-sm text-muted-foreground">
              z {sheet?.duration_min} min
            </span>
          </p>
        </div>
      </section>

      {comparison ? (
        <section aria-labelledby="porownanie" className="mb-8">
          <h2 id="porownanie" className="mb-2 text-lg font-semibold">
            Porównanie z poprzednimi podejściami
          </h2>
          <p className="text-sm">
            Poprzednio:{" "}
            <strong
              className={
                comparison.vsLast >= 0
                  ? "text-green-600 dark:text-green-400"
                  : "text-red-500"
              }
            >
              {comparison.vsLast > 0 ? "+" : ""}
              {comparison.vsLast} p.p.
            </strong>{" "}
            · względem najlepszego ({comparison.best}%):{" "}
            <strong>
              {comparison.vsBest > 0 ? "+" : ""}
              {comparison.vsBest} p.p.
            </strong>{" "}
            · podejść wcześniej: {comparison.attempts}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {[...previous]
              .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
              .map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/egzaminy/podejscie/${p.id}/wynik`}
                    className="text-primary underline"
                  >
                    {new Date(p.submittedAt).toLocaleDateString("pl-PL")}
                  </Link>{" "}
                  — {p.pct}% · {formatDuration(p.seconds)}
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="dzialy" className="mb-8">
        <h2 id="dzialy" className="mb-3 text-lg font-semibold">
          Wynik per dział
        </h2>
        <ul className="space-y-2">
          {summary.byTopic.map((t) => (
            <li key={t.topicId} className="text-sm">
              <div className="mb-1 flex justify-between gap-3">
                <span>{t.label}</span>
                <span className="shrink-0 text-muted-foreground">
                  {formatPoints(t.points)} / {formatPoints(t.maxPoints)} pkt · {t.pct}%
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="presentation"
              >
                <div
                  className={cn(
                    "h-full",
                    t.pct >= 70
                      ? "bg-green-500"
                      : t.pct >= 40
                        ? "bg-amber-500"
                        : "bg-red-500",
                  )}
                  style={{ width: `${t.pct}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="czasy" className="mb-8">
        <h2 id="czasy" className="mb-3 text-lg font-semibold">
          Czas na zadanie
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-4">Zadanie</th>
                <th className="py-1 pr-4">Punkty</th>
                <th className="py-1">Czas</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="py-1.5 pr-4">{c.n}</td>
                  <td className="py-1.5 pr-4">
                    {c.answered
                      ? c.review.points === null
                        ? "do oceny"
                        : formatPoints(c.review.points)
                      : "0 (bez odpowiedzi)"}{" "}
                    / {formatPoints(c.review.maxPoints)}
                  </td>
                  <td className="py-1.5">
                    {c.answered ? formatDuration(c.seconds) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {queue.length > 0 ? (
        <section aria-labelledby="kolejka" className="mb-10">
          <h2 id="kolejka" className="mb-1 text-lg font-semibold">
            Do oceny ({queue.length})
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Zadania otwarte oceniasz sam wg schematu punktowania. Wynik zaktualizuje się
            po każdej ocenie.
          </p>
          <div className="space-y-10">
            {queue.map((c) => (
              <div key={c.id} className="border-t border-border pt-6">
                <ReviewWithGrade
                  attemptId={attempt.id}
                  review={c.review}
                  response={c.response}
                  title={`Zadanie ${c.n}`}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="przeglad" className="mb-10">
        <h2 id="przeglad" className="mb-3 text-lg font-semibold">
          Przegląd zadań z kluczem
        </h2>
        <div className="space-y-3">
          {cards
            .filter((c) => !queue.includes(c))
            .map((c) => (
              <details key={c.id} className="rounded-xl border border-border">
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                  Zadanie {c.n} —{" "}
                  {c.answered
                    ? c.review.points === null
                      ? "do oceny"
                      : `${formatPoints(c.review.points)} / ${formatPoints(c.review.maxPoints)} pkt`
                    : "bez odpowiedzi"}
                </summary>
                <div className="p-4">
                  <ReviewWithGrade
                    attemptId={attempt.id}
                    review={c.review}
                    response={c.response}
                    title={`Zadanie ${c.n}`}
                  />
                </div>
              </details>
            ))}
        </div>
      </section>

      <div className="flex gap-3">
        <Link
          href={`/egzaminy/${attempt.exam_sheet_id}`}
          className={cn(buttonVariants({ size: "lg" }))}
        >
          Rozwiąż ponownie
        </Link>
        <Link
          href="/egzaminy"
          className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
        >
          Lista arkuszy
        </Link>
      </div>
    </>
  );
}

function summarizePct(points: number, max: number): number {
  return max > 0 ? Math.round((points / max) * 10000) / 100 : 0;
}

export default function Page({ params }: { params: Promise<{ attemptId: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Result params={params} />
    </Suspense>
  );
}
