"use client";

import { countWords, wordRangeStatus } from "@/lib/text/words";
import type { ContentOf } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

const FIELD =
  "border-input bg-background focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 disabled:opacity-70";

type Common = { id: string; disabled?: boolean };

export function ShortAnswerInput({
  id,
  value,
  onChange,
  disabled,
  content,
}: Common & {
  value: string;
  onChange: (text: string) => void;
  content: ContentOf<"open_short">;
}) {
  return (
    <div className="flex max-w-md items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Twoja odpowiedź
      </label>
      <input
        id={id}
        type="text"
        inputMode={content.answerFormat === "number" ? "decimal" : "text"}
        autoComplete="off"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Twoja odpowiedź"
        className={cn(FIELD, "h-11")}
      />
      {content.unit ? (
        <span className="shrink-0 text-muted-foreground">{content.unit}</span>
      ) : null}
    </div>
  );
}

export function LongAnswerInput({
  id,
  value,
  onChange,
  disabled,
  content,
}: Common & {
  value: string;
  onChange: (text: string) => void;
  content: ContentOf<"open_long">;
}) {
  const words = countWords(value);
  const over = content.maxWords !== undefined && words > content.maxWords;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        Zapisz rozwiązanie krok po kroku (obliczenia, uzasadnienie, odpowiedź).
      </label>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={10}
        className={cn(FIELD, "min-h-48 resize-y font-mono text-sm leading-relaxed")}
        spellCheck={false}
      />
      <p className={cn("text-xs", over ? "text-red-500" : "text-muted-foreground")}>
        {words} {content.maxWords ? `/ ${content.maxWords} ` : ""}słów
      </p>
    </div>
  );
}

const RANGE_LABEL = {
  below: "poniżej wymaganego minimum",
  ok: "w wymaganym zakresie",
  above: "powyżej limitu",
  none: "",
} as const;

export function EssayInput({
  id,
  value,
  onChange,
  disabled,
  content,
}: Common & {
  value: string;
  onChange: (text: string) => void;
  content: ContentOf<"essay">;
}) {
  const words = countWords(value);
  const status = wordRangeStatus(words, content.minWords, content.maxWords);
  const required =
    content.minWords !== undefined && content.maxWords !== undefined
      ? `${content.minWords}–${content.maxWords}`
      : content.minWords !== undefined
        ? `min. ${content.minWords}`
        : content.maxWords !== undefined
          ? `maks. ${content.maxWords}`
          : null;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="sr-only">
        Twoja praca
      </label>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={16}
        className={cn(FIELD, "min-h-80 resize-y leading-relaxed")}
      />
      <p
        aria-live="polite"
        className={cn(
          "text-sm",
          status === "ok" && "text-green-600 dark:text-green-400",
          status === "below" && "text-amber-600 dark:text-amber-400",
          status === "above" && "text-red-500",
          status === "none" && "text-muted-foreground",
        )}
      >
        <strong>{words}</strong> słów
        {required ? ` (wymagane: ${required})` : ""}
        {status !== "none" && status !== "ok" ? ` — ${RANGE_LABEL[status]}` : ""}
      </p>
    </div>
  );
}

export function CodeInput({
  id,
  value,
  onChange,
  disabled,
  language,
  label,
}: Common & {
  value: string;
  onChange: (text: string) => void;
  language: string;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {label}{" "}
        <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-semibold">
          {language}
        </span>
      </label>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            const el = e.currentTarget;
            const { selectionStart, selectionEnd } = el;
            onChange(`${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`);
            requestAnimationFrame(() =>
              el.setSelectionRange(selectionStart + 4, selectionStart + 4),
            );
          }
        }}
        rows={14}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={cn(FIELD, "min-h-64 resize-y font-mono text-sm leading-relaxed")}
      />
    </div>
  );
}
