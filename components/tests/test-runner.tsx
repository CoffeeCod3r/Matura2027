"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Flag, SkipForward } from "lucide-react";
import { ReviewCard } from "@/components/tasks/review-card";
import { SelfGradeSection } from "@/components/tasks/self-grade-panel";
import { TaskRenderer } from "@/components/tasks/task-renderer";
import { Button } from "@/components/ui/button";
import type { SelfGradeSelection } from "@/lib/grading/self-grade";
import { finishAttempt, saveSelfGrade, submitAnswer } from "@/lib/tests/attempt-actions";
import { Stopwatch } from "@/lib/tests/stopwatch";
import type { FeedbackMode } from "@/lib/tests/config";
import { emptyResponse, isAnswered } from "@/lib/tasks/response";
import type { ReviewData } from "@/lib/tasks/review";
import type { RenderableTask, TaskResponse } from "@/lib/tasks/types";

type Props = {
  attemptId: string;
  feedback: FeedbackMode;
  tasks: RenderableTask[];
  startIndex: number;
};

export function TestRunner({ attemptId, feedback, tasks, startIndex }: Props) {
  const router = useRouter();
  const [index, setIndex] = useState(startIndex);
  const task = tasks[index]!;
  const [response, setResponse] = useState<TaskResponse>(() => emptyResponse(task));
  const [review, setReview] = useState<ReviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const watch = useRef<Stopwatch>(new Stopwatch());

  // stoper per zadanie; pauza, gdy karta jest w tle
  useEffect(() => {
    const sw = watch.current;
    sw.start();
    const onVisibility = () => (document.hidden ? sw.pause() : sw.resume());
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [index]);

  const isLast = index === tasks.length - 1;
  const needsGrade =
    review !== null && review.selfGrade !== null && review.points === null;

  const goNext = () => {
    if (isLast) {
      startTransition(async () => {
        const result = await finishAttempt(attemptId);
        if (!result.ok) return setError(result.message);
        router.push(`/testy/${attemptId}/wynik`);
      });
      return;
    }
    const next = tasks[index + 1]!;
    setIndex(index + 1);
    setResponse(emptyResponse(next));
    setReview(null);
    setError(null);
  };

  const submit = () => {
    setError(null);
    startTransition(async () => {
      watch.current.pause();
      const result = await submitAnswer({
        attemptId,
        taskId: task.id,
        response,
        timeSpentS: watch.current.elapsedSeconds(),
      });
      if (!result.ok) {
        watch.current.resume();
        return setError(result.message);
      }
      if (result.review) return setReview(result.review);
      goNext();
    });
  };

  const grade = (selection: SelfGradeSelection) => {
    setError(null);
    startTransition(async () => {
      const result = await saveSelfGrade({ attemptId, taskId: task.id, selection });
      if (!result.ok) return setError(result.message);
      setReview(result.review);
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-1 flex justify-between text-sm text-muted-foreground">
          <span>
            Zadanie {index + 1} z {tasks.length}
          </span>
          <span>{task.maxPoints} pkt</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={tasks.length}
          aria-valuenow={index + (review ? 1 : 0)}
          aria-label="Postęp testu"
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${((index + (review ? 1 : 0)) / tasks.length) * 100}%` }}
          />
        </div>
      </div>

      {review ? (
        <ReviewCard
          review={review}
          response={response}
          selfGradeSlot={
            review.selfGrade ? (
              <SelfGradeSection
                scheme={review.selfGrade}
                points={review.points}
                pending={pending}
                error={error}
                onSubmit={grade}
              />
            ) : null
          }
        />
      ) : (
        <TaskRenderer key={task.id} task={task} value={response} onChange={setResponse} />
      )}

      {error && !review ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {review ? (
          <Button size="lg" onClick={goNext} disabled={pending || needsGrade}>
            {isLast ? (
              <>
                <Flag aria-hidden /> Zakończ test
              </>
            ) : (
              <>
                Dalej <ArrowRight aria-hidden />
              </>
            )}
          </Button>
        ) : (
          <>
            <Button
              size="lg"
              onClick={submit}
              disabled={pending || !isAnswered(task, response)}
            >
              {pending
                ? "Zapisywanie…"
                : feedback === "learn"
                  ? "Sprawdź"
                  : isLast
                    ? "Zapisz i zakończ"
                    : "Zapisz i dalej"}
            </Button>
            <Button size="lg" variant="outline" onClick={goNext} disabled={pending}>
              <SkipForward aria-hidden /> {isLast ? "Pomiń i zakończ" : "Pomiń"}
            </Button>
          </>
        )}
        {needsGrade ? (
          <p className="self-center text-sm text-muted-foreground">
            Oceń odpowiedź, aby przejść dalej.
          </p>
        ) : null}
      </div>
    </div>
  );
}
