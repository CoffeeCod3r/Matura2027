"use client";

import { useMemo, useState } from "react";
import { Md } from "@/components/markdown/md";
import { Button } from "@/components/ui/button";
import {
  SelfGradeError,
  scoreSelfGrade,
  type SelfGradeScheme,
  type SelfGradeSelection,
} from "@/lib/grading/self-grade";
import { cn } from "@/lib/utils";

function initialSelection(
  scheme: SelfGradeScheme,
  points: number | null,
): SelfGradeSelection {
  switch (scheme.kind) {
    case "checklist":
      return { kind: "checklist", checked: [] };
    case "levels":
      return { kind: "levels", values: {} };
    case "free":
      return {
        kind: "free",
        points: points !== null && scheme.options.includes(points) ? points : 0,
      };
  }
}

type Props = {
  scheme: SelfGradeScheme;
  /** Aktualne punkty (np. wynik automatyczny, który można zmienić). */
  currentPoints?: number | null;
  pending?: boolean;
  error?: string | null;
  submitLabel?: string;
  onSubmit: (selection: SelfGradeSelection) => void;
};

/** Samoocena: użytkownik zaznacza przyznane punkty wg schematu punktowania. */
export function SelfGradePanel({
  scheme,
  currentPoints = null,
  pending,
  error,
  submitLabel = "Zapisz ocenę",
  onSubmit,
}: Props) {
  const [selection, setSelection] = useState<SelfGradeSelection>(() =>
    initialSelection(scheme, currentPoints),
  );

  const total = useMemo(() => {
    try {
      return scoreSelfGrade(scheme, selection);
    } catch (e) {
      if (e instanceof SelfGradeError) return null;
      throw e;
    }
  }, [scheme, selection]);

  return (
    <section
      aria-label="Samoocena"
      className="space-y-4 rounded-xl border border-primary/40 bg-primary/5 p-4"
    >
      <h3 className="font-semibold">Oceń swoją odpowiedź</h3>

      {scheme.kind === "checklist" && selection.kind === "checklist" ? (
        <ul className="space-y-2">
          {scheme.items.map((item) => (
            <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1.5 size-4 shrink-0 accent-primary"
                  checked={selection.checked.includes(item.id)}
                  onChange={(e) =>
                    setSelection({
                      kind: "checklist",
                      checked: e.target.checked
                        ? [...selection.checked, item.id]
                        : selection.checked.filter((id) => id !== item.id),
                    })
                  }
                />
                <span className="min-w-0 flex-1">
                  <Md className="space-y-1">{item.label}</Md>
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {Math.round(item.points * 100) / 100} pkt
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}

      {scheme.kind === "levels" && selection.kind === "levels" ? (
        <div className="space-y-3">
          {scheme.criteria.map((criterion) => (
            <fieldset key={criterion.id} className="rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-medium">
                {criterion.name} (maks. {criterion.maxPoints} pkt)
              </legend>
              <div className="space-y-1">
                {[
                  ...criterion.levels,
                  ...(criterion.levels.some((l) => l.points === 0)
                    ? []
                    : [{ points: 0, description: "Brak spełnienia kryterium" }]),
                ]
                  .sort((a, b) => b.points - a.points)
                  .map((level) => (
                    <label
                      key={level.points}
                      className="flex cursor-pointer items-start gap-3 text-sm"
                    >
                      <input
                        type="radio"
                        className="mt-1 size-4 shrink-0 accent-primary"
                        name={`${criterion.id}`}
                        checked={(selection.values[criterion.id] ?? 0) === level.points}
                        onChange={() =>
                          setSelection({
                            kind: "levels",
                            values: { ...selection.values, [criterion.id]: level.points },
                          })
                        }
                      />
                      <span className="w-12 shrink-0 font-semibold">
                        {level.points} pkt
                      </span>
                      <Md className="min-w-0 flex-1 space-y-1">{level.description}</Md>
                    </label>
                  ))}
              </div>
            </fieldset>
          ))}
        </div>
      ) : null}

      {scheme.kind === "free" && selection.kind === "free" ? (
        <fieldset>
          <legend className="sr-only">Liczba punktów</legend>
          <div className="flex flex-wrap gap-2">
            {scheme.options.map((points) => (
              <label
                key={points}
                className={cn(
                  "flex h-10 min-w-12 cursor-pointer items-center justify-center rounded-lg border border-border px-3 text-sm font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary/10",
                )}
              >
                <input
                  type="radio"
                  name="free-points"
                  className="sr-only"
                  checked={selection.points === points}
                  onChange={() => setSelection({ kind: "free", points })}
                />
                {points}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={pending || total === null}
          onClick={() => onSubmit(selection)}
        >
          {pending ? "Zapisywanie…" : submitLabel}
        </Button>
        <span aria-live="polite" className="text-sm font-medium">
          Razem: {total ?? "—"} / {scheme.maxPoints} pkt
        </span>
        {error ? (
          <span role="alert" className="text-sm text-red-500">
            {error}
          </span>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Sekcja samooceny: otwarta, dopóki zadanie nie ma punktów; po ocenie zwinięta
 * („Zmień ocenę”), żeby można było poprawić pomyłkę.
 */
export function SelfGradeSection({
  scheme,
  points,
  pending,
  error,
  onSubmit,
}: {
  scheme: SelfGradeScheme;
  points: number | null;
  pending?: boolean;
  error?: string | null;
  onSubmit: (selection: SelfGradeSelection) => void;
}) {
  const panel = (
    <SelfGradePanel
      scheme={scheme}
      currentPoints={points}
      pending={pending}
      error={error}
      onSubmit={onSubmit}
      submitLabel={points === null ? "Zapisz ocenę" : "Zmień ocenę"}
    />
  );
  if (points === null) return panel;
  return (
    <details className="rounded-xl border border-border">
      <summary className="cursor-pointer px-4 py-2 text-sm font-medium">
        Zmień ocenę
      </summary>
      <div className="p-3">{panel}</div>
    </details>
  );
}
