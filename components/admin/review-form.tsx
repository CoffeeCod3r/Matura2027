"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveReview, type ReviewState } from "@/lib/admin/review-actions";

const TYPES = [
  ["closed_single", "Zamknięte — jedna odpowiedź"],
  ["closed_multi", "Zamknięte — wiele odpowiedzi"],
  ["true_false", "Prawda / fałsz"],
  ["matching", "Dopasowanie"],
  ["open_short", "Otwarte krótkie"],
  ["open_long", "Otwarte rozbudowane"],
  ["essay", "Wypracowanie"],
  ["code", "Kod"],
  ["sql", "SQL"],
] as const;

const fieldClass =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export type ReviewFormTask = {
  id: string;
  type: string;
  content: string;
  answerKey: string;
  maxPoints: number;
  topicId: string;
  explanation: string;
  published: boolean;
};

export function ReviewForm({
  task,
  topics,
}: {
  task: ReviewFormTask;
  topics: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(
    saveReview,
    null,
  );

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="taskId" value={task.id} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="type">Typ zadania</Label>
          <select
            id="type"
            name="type"
            defaultValue={task.type}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
          >
            {TYPES.map(([value, label]) => (
              <option key={value} value={value} className="bg-background">
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="max_points">Punkty</Label>
          <Input
            id="max_points"
            name="max_points"
            type="number"
            step="0.5"
            min="0.5"
            defaultValue={task.maxPoints}
            required
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="topic_id">Dział</Label>
        <select
          id="topic_id"
          name="topic_id"
          defaultValue={task.topicId}
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id} className="bg-background">
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="content">Treść (content, JSON)</Label>
        <textarea
          id="content"
          name="content"
          rows={14}
          defaultValue={task.content}
          spellCheck={false}
          className={fieldClass}
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="answer_key">Klucz i schemat oceniania (answer_key, JSON)</Label>
        <textarea
          id="answer_key"
          name="answer_key"
          rows={10}
          defaultValue={task.answerKey}
          spellCheck={false}
          className={fieldClass}
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="explanation">Wyjaśnienie (opcjonalnie)</Label>
        <textarea
          id="explanation"
          name="explanation"
          rows={3}
          defaultValue={task.explanation}
          className={fieldClass}
        />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="published"
          defaultChecked={task.published}
          className="size-4 accent-primary"
        />
        Opublikowane (widoczne w testach i arkuszach)
      </label>

      {state && !state.ok ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="intent" value="approve" disabled={pending}>
          {pending ? "Zapisuję…" : "Zatwierdź i dalej"}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="keep"
          variant="outline"
          disabled={pending}
        >
          Zapisz, zostaw do przeglądu
        </Button>
      </div>
    </form>
  );
}
