"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createCardAction, type FormState } from "@/lib/flashcards/actions";
import type { TopicOptionGroup } from "@/lib/flashcards/data";
import { CARD_KIND_LABELS, CARD_KINDS, type CardKind } from "@/lib/flashcards/schemas";
import { FIELD, TopicSelect } from "./topic-select";

const AREA =
  "border-input bg-background min-h-24 w-full rounded-lg border px-3 py-2 text-base";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function CardForm({ groups }: { groups: TopicOptionGroup[] }) {
  const [kind, setKind] = useState<CardKind>("basic");
  const [state, action, pending] = useActionState<FormState, FormData>(
    createCardAction,
    {},
  );

  return (
    <form action={action} className="space-y-4" key={state.ok ? "reset" : "form"}>
      <Field label="Talia (dział)">
        <TopicSelect groups={groups} />
      </Field>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Typ fiszki</legend>
        <div className="flex flex-wrap gap-2">
          {CARD_KINDS.map((k) => (
            <label
              key={k}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary/10"
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              {CARD_KIND_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "basic" || kind === "formula" ? (
        <>
          <Field label={kind === "formula" ? "Przód (nazwa wzoru / pytanie)" : "Przód"}>
            <textarea name="front" required className={AREA} />
          </Field>
          <Field
            label={kind === "formula" ? "Tył (wzór w KaTeX)" : "Tył"}
            hint={
              kind === "formula"
                ? "Np. $a^2 + b^2 = c^2$ albo blok $$…$$."
                : "Markdown, wzory w $…$."
            }
          >
            <textarea name="back" required className={AREA} />
          </Field>
          {kind === "formula" ? (
            <Field label="Objaśnienie (opcjonalnie)">
              <textarea name="note" className={AREA} />
            </Field>
          ) : null}
        </>
      ) : null}

      {kind === "vocab" ? (
        <>
          <Field label="Słówko / zwrot (angielski)">
            <input name="front" required className={FIELD} lang="en" />
          </Field>
          <Field label="Tłumaczenie">
            <input name="back" required className={FIELD} />
          </Field>
          <Field label="Przykład użycia">
            <input name="example" required className={FIELD} lang="en" />
          </Field>
          <Field label="Część mowy (opcjonalnie)">
            <input name="partOfSpeech" className={FIELD} placeholder="np. adj." />
          </Field>
        </>
      ) : null}

      {kind === "reading" ? (
        <>
          <Field label="Tytuł lektury">
            <input name="front" required className={FIELD} />
          </Field>
          <Field label="Autor">
            <input name="author" required className={FIELD} />
          </Field>
          <Field label="Epoka">
            <input name="epoch" required className={FIELD} />
          </Field>
          <Field label="Problematyka" hint="Każdy punkt w osobnej linii.">
            <textarea name="problems" required className={AREA} />
          </Field>
          <Field label="Motywy (opcjonalnie)" hint="W osobnych liniach albo po średniku.">
            <textarea name="motifs" className={AREA} />
          </Field>
        </>
      ) : null}

      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "rounded-md bg-emerald-500/15 px-3 py-2 text-sm"
              : "rounded-md bg-destructive/15 px-3 py-2 text-sm"
          }
        >
          {state.message}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        <Plus aria-hidden /> {pending ? "Zapisywanie…" : "Dodaj fiszkę"}
      </Button>
    </form>
  );
}
