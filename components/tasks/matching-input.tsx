"use client";

import { Md } from "@/components/markdown/md";
import type { ItemMark } from "@/lib/grading";
import type { ContentOf, ResponseOf } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKL";

type Props = {
  name: string;
  content: ContentOf<"matching">;
  value: ResponseOf<"matching">["pairs"];
  onChange: (pairs: ResponseOf<"matching">["pairs"]) => void;
  disabled?: boolean;
  marks?: Record<string, ItemMark>;
};

/** Dopasowanie: elementy prawej kolumny mają litery, do każdego lewego wybieramy literę z listy. */
export function MatchingInput({
  name,
  content,
  value,
  onChange,
  disabled,
  marks,
}: Props) {
  const current = new Map(value.map((p) => [p.left, p.right]));
  const set = (left: string, right: string) => {
    const rest = value.filter((p) => p.left !== left);
    onChange(right ? [...rest, { left, right }] : rest);
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ol className="space-y-2" aria-label="Elementy do dopasowania">
        {content.left.map((item, index) => {
          const mark = marks?.[item.id];
          const id = `${name}-${item.id}`;
          return (
            <li
              key={item.id}
              className={cn(
                "flex items-center gap-3 rounded-lg border border-border px-3 py-2",
                mark === "correct" && "border-green-500 bg-green-500/10",
                mark === "incorrect" && "border-red-500 bg-red-500/10",
                mark === "missed" && "border-dashed border-green-500",
              )}
            >
              <span className="w-5 shrink-0 font-semibold text-muted-foreground">
                {index + 1}.
              </span>
              <label htmlFor={id} className="min-w-0 flex-1">
                <Md className="space-y-1">{item.text}</Md>
              </label>
              <select
                id={id}
                disabled={disabled}
                value={current.get(item.id) ?? ""}
                onChange={(event) => set(item.id, event.target.value)}
                className="h-9 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">—</option>
                {content.right.map((option, i) => (
                  <option key={option.id} value={option.id}>
                    {LETTERS[i]}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ol>
      <ul className="space-y-2" aria-label="Możliwe dopasowania">
        {content.right.map((item, index) => (
          <li
            key={item.id}
            className="flex items-start gap-3 rounded-lg bg-muted/40 px-3 py-2"
          >
            <span className="w-5 shrink-0 font-semibold text-muted-foreground">
              {LETTERS[index]}.
            </span>
            <Md className="min-w-0 space-y-1">{item.text}</Md>
          </li>
        ))}
      </ul>
    </div>
  );
}
