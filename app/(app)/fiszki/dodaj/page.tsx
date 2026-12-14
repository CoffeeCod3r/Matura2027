import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardForm } from "@/components/flashcards/card-form";
import { PageHeader } from "@/components/layout/page-header";
import { getTopicOptions } from "@/lib/flashcards/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dodaj fiszkę" };

async function Form() {
  await connection();
  const groups = await getTopicOptions(await createClient());
  return (
    <div className="max-w-xl rounded-xl border border-border bg-card p-4 md:p-6">
      <CardForm groups={groups} />
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader
        title="Dodaj fiszkę"
        description="Zwykła, wzór (KaTeX), słówko angielskie z przykładem albo lektura."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Form />
      </Suspense>
    </>
  );
}
