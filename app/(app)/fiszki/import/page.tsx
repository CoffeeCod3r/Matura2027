import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ImportForm } from "@/components/flashcards/import-form";
import { PageHeader } from "@/components/layout/page-header";
import { getTopicOptions } from "@/lib/flashcards/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Import fiszek" };

async function Form() {
  await connection();
  const groups = await getTopicOptions(await createClient());
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-card p-4 md:p-6">
        <ImportForm groups={groups} />
      </div>
      <div className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">Format pliku</h2>
        <p>
          <strong>CSV</strong> z nagłówkiem (separator <code>,</code>, <code>;</code> lub
          tabulator) albo <strong>JSON</strong> (tablica lub{" "}
          <code>{'{ "cards": [...] }'}</code>). Kolumny:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>front</code>, <code>back</code> — przód i tył (Markdown, wzory{" "}
            <code>$…$</code>);
          </li>
          <li>
            <code>kind</code> — <code>basic</code> (domyślnie), <code>formula</code>,{" "}
            <code>vocab</code>, <code>reading</code>;
          </li>
          <li>
            <code>topic</code> — dział w formie <code>przedmiot/kod</code>, np.{" "}
            <code>polski-pp/2.6</code> (bez niego użyta zostanie talia z formularza);
          </li>
          <li>
            <code>id</code> — klucz fiszki: ponowny import zaktualizuje ją zamiast
            dublować;
          </li>
          <li>
            <code>vocab</code>: <code>example</code> (wymagany),{" "}
            <code>part_of_speech</code>; <code>formula</code>: <code>note</code>;
          </li>
          <li>
            <code>reading</code>: <code>front</code> = tytuł, <code>author</code>,{" "}
            <code>epoch</code>, <code>problems</code>, <code>motifs</code> (listy po{" "}
            <code>;</code> lub <code>|</code>).
          </li>
        </ul>
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">
          {`kind,topic,front,back,example\nbasic,matematyka-pp/1,Stolica Polski?,Warszawa,\nvocab,angielski-pp/1,reluctant,niechętny,He was reluctant to help.`}
        </pre>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader
        title="Import fiszek"
        description="Wczytaj własne fiszki z pliku CSV lub JSON (do 1000 naraz)."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Form />
      </Suspense>
    </>
  );
}
