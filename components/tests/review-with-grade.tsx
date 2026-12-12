"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ReviewCard } from "@/components/tasks/review-card";
import { SelfGradeSection } from "@/components/tasks/self-grade-panel";
import type { SelfGradeSelection } from "@/lib/grading/self-grade";
import { saveSelfGrade } from "@/lib/tests/attempt-actions";
import type { ReviewData } from "@/lib/tasks/review";
import type { TaskResponse } from "@/lib/tasks/types";

/** Karta przeglądu na ekranie wyniku — z możliwością samooceny / zmiany oceny. */
export function ReviewWithGrade({
  attemptId,
  review: initial,
  response,
  title,
}: {
  attemptId: string;
  review: ReviewData;
  response: TaskResponse;
  title: string;
}) {
  const router = useRouter();
  const [review, setReview] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const grade = (selection: SelfGradeSelection) =>
    start(async () => {
      setError(null);
      const result = await saveSelfGrade({ attemptId, taskId: review.taskId, selection });
      if (!result.ok) return setError(result.message);
      setReview(result.review);
      router.refresh();
    });

  return (
    <ReviewCard
      review={review}
      response={response}
      title={<h3 className="text-base font-semibold">{title}</h3>}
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
  );
}
