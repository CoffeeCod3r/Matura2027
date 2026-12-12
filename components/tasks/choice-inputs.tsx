"use client";

import { Check, X } from "lucide-react";
import { Md } from "@/components/markdown/md";
import type { ItemMark } from "@/lib/grading";
import type { ContentOf, ResponseOf } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKL";

const MARK_STYLES: Record<ItemMark, string> = {
  correct: "border-green-500 bg-green-500/10",
  incorrect: "border-red-500 bg-red-500/10",
  missed: "border-dashed border-green-500",
};

const MARK_LABEL: Record<ItemMark, string> = {
  correct: "poprawna",
  incorrect: "błędna",
  missed: "poprawna (nie zaznaczono)",
};

function MarkBadge({ mark }: { mark: ItemMark | undefined }) {
  if (!mark) return null;
  return (
    <span
      className={cn(
        "ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-medium",
        mark === "incorrect" ? "text-red-500" : "text-green-600 dark:text-green-400",
      )}
    >
      {mark === "incorrect" ? (
        <X className="size-3.5" aria-hidden />
      ) : (
        <Check className="size-3.5" aria-hidden />
      )}
      {MARK_LABEL[mark]}
    </span>
  );
}

type OptionsProps = {
  name: string;
  options: ContentOf<"closed_single">["options"];
  multiple: boolean;
  selected: string[];
  onChange: (selected: string[]) => void;
  disabled?: boolean;
  marks?: Record<string, ItemMark>;
};

/** Lista opcji: radio (jednokrotny wybór) lub checkbox (wielokrotny). */
export function OptionsInput({
  name,
  options,
  multiple,
  selected,
  onChange,
  disabled,
  marks,
}: OptionsProps) {
  const toggle = (id: string) => {
    if (!multiple) return onChange([id]);
    onChange(
      selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id],
    );
  };

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">
        {multiple ? "Zaznacz wszystkie poprawne odpowiedzi" : "Wybierz jedną odpowiedź"}
      </legend>
      {options.map((option, index) => {
        const mark = marks?.[option.id];
        return (
          <label
            key={option.id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 transition-colors hover:bg-accent/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5",
              disabled && "cursor-default hover:bg-transparent",
              mark && MARK_STYLES[mark],
            )}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={option.id}
              checked={selected.includes(option.id)}
              onChange={() => toggle(option.id)}
              className="mt-1.5 size-4 shrink-0 accent-primary"
            />
            <span className="mt-0.5 w-5 shrink-0 font-semibold text-muted-foreground">
              {LETTERS[index]}.
            </span>
            <Md className="min-w-0 flex-1 space-y-1">{option.text}</Md>
            <MarkBadge mark={mark} />
          </label>
        );
      })}
    </fieldset>
  );
}

type TrueFalseProps = {
  name: string;
  statements: ContentOf<"true_false">["statements"];
  value: ResponseOf<"true_false">["verdicts"];
  onChange: (verdicts: ResponseOf<"true_false">["verdicts"]) => void;
  disabled?: boolean;
  marks?: Record<string, ItemMark>;
};

export function TrueFalseInput({
  name,
  statements,
  value,
  onChange,
  disabled,
  marks,
}: TrueFalseProps) {
  const current = new Map(value.map((v) => [v.id, v.value]));
  const set = (id: string, verdict: boolean) =>
    onChange([...value.filter((v) => v.id !== id), { id, value: verdict }]);

  return (
    <div className="space-y-2">
      {statements.map((statement, index) => {
        const mark = marks?.[statement.id];
        return (
          <fieldset
            key={statement.id}
            disabled={disabled}
            className={cn(
              "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border px-3 py-2.5",
              mark && MARK_STYLES[mark],
            )}
          >
            <legend className="sr-only">Stwierdzenie {index + 1}</legend>
            <span className="w-5 shrink-0 font-semibold text-muted-foreground">
              {index + 1}.
            </span>
            <Md className="min-w-0 flex-1 basis-56 space-y-1">{statement.text}</Md>
            <span className="flex shrink-0 gap-3">
              {([true, false] as const).map((verdict) => (
                <label
                  key={String(verdict)}
                  className="flex cursor-pointer items-center gap-1.5 text-sm font-medium"
                >
                  <input
                    type="radio"
                    name={`${name}-${statement.id}`}
                    checked={current.get(statement.id) === verdict}
                    onChange={() => set(statement.id, verdict)}
                    className="size-4 accent-primary"
                  />
                  {verdict ? "Prawda" : "Fałsz"}
                </label>
              ))}
            </span>
            <MarkBadge mark={mark} />
          </fieldset>
        );
      })}
    </div>
  );
}
