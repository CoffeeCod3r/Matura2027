import type { ReactNode } from "react";
import { CheckCircle2, CircleDashed, CircleX, MinusCircle } from "lucide-react";
import { Md } from "@/components/markdown/md";
import { toRenderable, type TaskResponse } from "@/lib/tasks/types";
import type { ReviewData } from "@/lib/tasks/review";
import { formatPoints } from "@/lib/text/format";
import { cn } from "@/lib/utils";
import { AnswerKey } from "./answer-key";
import { TaskReadOnly } from "./task-readonly";

function ResultBanner({
  points,
  maxPoints,
}: {
  points: number | null;
  maxPoints: number;
}) {
  if (points === null) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-sm font-medium text-amber-700 dark:text-amber-300">
        <CircleDashed className="size-4" aria-hidden /> Oczekuje na samoocenę (do
        zdobycia: {maxPoints} pkt)
      </p>
    );
  }
  const full = points >= maxPoints;
  const none = points <= 0;
  const Icon = full ? CheckCircle2 : none ? CircleX : MinusCircle;
  return (
    <p
      className={cn(
        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold",
        full && "bg-green-500/15 text-green-700 dark:text-green-300",
        none && "bg-red-500/15 text-red-700 dark:text-red-300",
        !full && !none && "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      )}
    >
      <Icon className="size-4" aria-hidden />
      {full ? "Poprawnie" : none ? "Niepoprawnie" : "Częściowo poprawnie"} —{" "}
      {formatPoints(points)} / {formatPoints(maxPoints)} pkt
    </p>
  );
}

/**
 * Pełny przegląd zadania: treść z zaznaczeniem poprawności, moja odpowiedź,
 * klucz + schemat punktowania, wyjaśnienie oraz (opcjonalnie) panel samooceny.
 */
export function ReviewCard({
  review,
  response,
  selfGradeSlot,
  title,
}: {
  review: ReviewData;
  response: TaskResponse;
  /** Panel samooceny wstrzykiwany przez rodzica (z obsługą zapisu). */
  selfGradeSlot?: ReactNode;
  title?: ReactNode;
}) {
  const task = toRenderable(review.taskId, review.payload, review.maxPoints);

  return (
    <article className="space-y-4">
      {title}
      <ResultBanner points={review.points} maxPoints={review.maxPoints} />
      <TaskReadOnly task={task} value={response} marks={review.marks} />

      <section
        aria-label="Klucz odpowiedzi"
        className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
      >
        <AnswerKey payload={review.payload} />
      </section>

      {review.explanation ? (
        <section
          aria-label="Wyjaśnienie"
          className="rounded-xl border-l-4 border-sky-500 bg-sky-500/10 px-4 py-3"
        >
          <h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">
            Wyjaśnienie
          </h4>
          <Md>{review.explanation}</Md>
        </section>
      ) : null}

      {selfGradeSlot}
    </article>
  );
}
