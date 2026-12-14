"use client";

import { useActionState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { importCardsAction, type FormState } from "@/lib/flashcards/actions";
import type { TopicOptionGroup } from "@/lib/flashcards/data";
import { TopicSelect } from "./topic-select";

export function ImportForm({ groups }: { groups: TopicOptionGroup[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    importCardsAction,
    {},
  );

  return (
    <form action={action} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-medium">
          Domyślna talia (dla wierszy bez kolumny „topic”)
        </span>
        <TopicSelect
          groups={groups}
          required={false}
          emptyLabel="— brak (każdy wiersz ma własny dział) —"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Plik CSV lub JSON</span>
        <input
          type="file"
          name="file"
          accept=".csv,.json,text/csv,application/json"
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-secondary file:px-3 file:py-2"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">…albo wklej zawartość</span>
        <textarea
          name="text"
          className="min-h-32 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-sm"
          placeholder={"front,back\nStolica Polski?,Warszawa"}
        />
      </label>

      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "rounded-md bg-emerald-500/15 px-3 py-2 text-sm"
              : "rounded-md bg-amber-500/15 px-3 py-2 text-sm"
          }
        >
          {state.message}
        </p>
      ) : null}
      {state.errors?.length ? (
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-3 text-sm">
          {state.errors.slice(0, 50).map((e, i) => (
            <li key={i}>
              {e.line > 0 ? `Wiersz ${e.line}: ` : ""}
              {e.message}
            </li>
          ))}
        </ul>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        <Upload aria-hidden /> {pending ? "Importowanie…" : "Importuj"}
      </Button>
    </form>
  );
}
