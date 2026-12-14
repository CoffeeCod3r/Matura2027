import type { TopicOptionGroup } from "@/lib/flashcards/data";

export const FIELD =
  "border-input bg-background h-10 w-full rounded-lg border px-3 text-base";

/** Wybór działu (talii) pogrupowany po przedmiocie. */
export function TopicSelect({
  groups,
  name = "topicId",
  required = true,
  emptyLabel,
}: {
  groups: TopicOptionGroup[];
  name?: string;
  required?: boolean;
  emptyLabel?: string;
}) {
  return (
    <select name={name} required={required} defaultValue="" className={FIELD}>
      <option value="" disabled={required}>
        {emptyLabel ?? "— wybierz dział —"}
      </option>
      {groups.map((g) => (
        <optgroup key={g.subject} label={g.subject}>
          {g.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {"  ".repeat(t.depth)}
              {t.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
