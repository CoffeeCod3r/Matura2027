import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { StudySession } from "@/components/flashcards/study-session";
import { PageHeader } from "@/components/layout/page-header";
import { getQueue } from "@/lib/flashcards/data";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

export const metadata: Metadata = { title: "Nauka fiszek" };

const ParamsSchema = z.object({
  dzial: z.uuid().optional(),
  przedmiot: z.uuid().optional(),
});

async function Session({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const raw = await searchParams;
  const parsed = ParamsSchema.safeParse({
    dzial: typeof raw.dzial === "string" ? raw.dzial : undefined,
    przedmiot: typeof raw.przedmiot === "string" ? raw.przedmiot : undefined,
  });
  const scope = parsed.success
    ? { topicId: parsed.data.dzial, subjectId: parsed.data.przedmiot }
    : {};

  const db = await createClient();
  const cards = await getQueue(db, scope);
  let title = "Dzisiejsza kolejka";
  if (scope.topicId) {
    const { data } = await db
      .from("topics")
      .select("title")
      .eq("id", scope.topicId)
      .maybeSingle();
    if (data) title = data.title;
  } else if (scope.subjectId) {
    const { data } = await db
      .from("subjects")
      .select("name, level")
      .eq("id", scope.subjectId)
      .maybeSingle();
    if (data) title = `${data.name} ${data.level}`;
  }
  return <StudySession cards={cards} title={title} backHref="/fiszki" />;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <PageHeader
        title="Nauka"
        description="Spacja odsłania odpowiedź, klawisze 1–4 oceniają. Na telefonie: dotknięcie i gesty."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Session searchParams={searchParams} />
      </Suspense>
    </>
  );
}
