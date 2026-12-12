"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createTest } from "@/lib/tests/create";
import { DIFFICULTY_LABELS, MAX_TEST_SIZE, type FeedbackMode } from "@/lib/tests/config";
import type { SelectOption } from "@/lib/curriculum/tree";
import { MASTERY_META, masteryLevel } from "@/lib/mastery";
import { cn } from "@/lib/utils";

export type SetupSubject = {
  id: string;
  name: string;
  level: string;
  taskCount: number;
  topics: SelectOption[];
};

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={disabled || pending}>
      <Play aria-hidden /> {pending ? "Tworzenie testu…" : "Rozpocznij test"}
    </Button>
  );
}

const FIELD = "border-input bg-background h-10 rounded-lg border px-3 text-base";

export function TestSetupForm({ subjects }: { subjects: SetupSubject[] }) {
  const firstWithTasks = subjects.find((s) => s.taskCount > 0) ?? subjects[0];
  const [subjectId, setSubjectId] = useState(firstWithTasks?.id ?? "");
  const [weak, setWeak] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState<FeedbackMode>("learn");

  const subject = subjects.find((s) => s.id === subjectId);
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <form action={createTest} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-sm font-medium">Przedmiot</span>
          <select
            name="subjectId"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setSelected(new Set());
            }}
            className={cn(FIELD, "w-full")}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id} disabled={s.taskCount === 0}>
                {s.name} {s.level}
                {s.taskCount === 0 ? " (brak zadań)" : ` (${s.taskCount} zadań)`}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-sm font-medium">
            Liczba zadań (maks. {MAX_TEST_SIZE})
          </span>
          <input
            name="count"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_TEST_SIZE}
            defaultValue={10}
            required
            className={cn(FIELD, "w-full")}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-sm font-medium">Poziom trudności</span>
          <select name="difficulty" defaultValue="any" className={cn(FIELD, "w-full")}>
            {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Tryb</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["learn", "Nauka", "wynik po każdym zadaniu"],
                ["exam", "Test", "wyniki na końcu"],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className="cursor-pointer rounded-lg border border-border px-3 py-1.5 has-[:checked]:border-primary has-[:checked]:bg-primary/5"
              >
                <input
                  type="radio"
                  name="feedback"
                  value={value}
                  checked={feedback === value}
                  onChange={() => setFeedback(value)}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Działy</legend>

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
          <input
            type="checkbox"
            name="weak"
            checked={weak}
            onChange={(e) => setWeak(e.target.checked)}
            className="mt-1 size-4 accent-primary"
          />
          <span>
            <span className="block text-sm font-semibold">Moje słabe działy</span>
            <span className="block text-xs text-muted-foreground">
              Do 5 działów z najniższym opanowaniem (poniżej 80%, wg ostatnich
              odpowiedzi). Wymaga wcześniejszych odpowiedzi.
            </span>
          </span>
        </label>

        {weak ? null : (
          <div>
            <div className="mb-2 flex items-center gap-3 text-xs">
              <span className="text-muted-foreground">
                {selected.size === 0
                  ? "Nic nie zaznaczono — cały przedmiot."
                  : `Zaznaczono: ${selected.size}`}
              </span>
              {selected.size > 0 ? (
                <button
                  type="button"
                  className="text-primary underline"
                  onClick={() => setSelected(new Set())}
                >
                  Wyczyść
                </button>
              ) : null}
            </div>
            <ul className="max-h-72 space-y-0.5 overflow-y-auto rounded-lg border border-border p-2">
              {subject?.topics.length ? (
                subject.topics.map((topic) => {
                  const meta = MASTERY_META[masteryLevel(topic.mastery)];
                  return (
                    <li
                      key={topic.id}
                      style={{ paddingLeft: `${topic.depth * 1.25}rem` }}
                    >
                      <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent/40">
                        <input
                          type="checkbox"
                          name="topicIds"
                          value={topic.id}
                          checked={selected.has(topic.id)}
                          onChange={() => toggle(topic.id)}
                          className="size-4 shrink-0 accent-primary"
                        />
                        <span
                          aria-hidden
                          className={cn("size-2.5 shrink-0 rounded-full", meta.dot)}
                          title={meta.label}
                        />
                        <span className="min-w-0 flex-1">{topic.label}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {topic.taskCount} zad.
                        </span>
                      </label>
                    </li>
                  );
                })
              ) : (
                <li className="px-2 py-3 text-sm text-muted-foreground">
                  Ten przedmiot nie ma jeszcze zadań.
                </li>
              )}
            </ul>
          </div>
        )}
      </fieldset>

      <Submit disabled={!subject || subject.taskCount === 0} />
    </form>
  );
}
