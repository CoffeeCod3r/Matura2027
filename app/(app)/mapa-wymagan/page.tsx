import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TopicTree } from "@/components/mapa/topic-tree";
import { getMapData } from "@/lib/curriculum/queries";
import { MASTERY_META, type MasteryLevel } from "@/lib/mastery";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mapa wymagań" };

const MESSAGES: Record<string, string> = {
  "brak-zadan": "W tym dziale nie ma jeszcze zadań.",
  blad: "Nie udało się rozpocząć testu. Spróbuj ponownie.",
};

function Legend() {
  return (
    <ul
      className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-label="Legenda kolorów"
    >
      {(Object.keys(MASTERY_META) as MasteryLevel[]).map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn("size-2.5 rounded-full", MASTERY_META[level].dot)}
          />
          {MASTERY_META[level].label}
          {level === "low"
            ? " (<50%)"
            : level === "medium"
              ? " (50–79%)"
              : level === "high"
                ? " (≥80%)"
                : ""}
        </li>
      ))}
    </ul>
  );
}

async function Notice({
  searchParams,
}: {
  searchParams: Promise<{ komunikat?: string }>;
}) {
  const { komunikat } = await searchParams;
  const text = komunikat ? MESSAGES[komunikat] : undefined;
  return text ? (
    <p role="status" className="mb-4 rounded-md bg-amber-500/15 px-3 py-2 text-sm">
      {text}
    </p>
  ) : null;
}

async function Map_() {
  await connection();
  const supabase = await createClient();
  const subjects = await getMapData(supabase);

  if (subjects.every((s) => s.roots.length === 0)) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-muted-foreground">
        Brak wymagań w bazie. Uruchom <code>npm run db:seed</code>, a potem{" "}
        <code>npm run db:import</code>.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {subjects.map((subject) => (
        <details
          key={subject.id}
          className="rounded-xl border border-border bg-card"
          open={subject.lessonCount + subject.taskCount > 0}
        >
          <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 px-4 py-3">
            <span className="text-lg font-semibold">{subject.name}</span>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
              {subject.level}
            </span>
            <span className="ml-auto text-xs text-muted-foreground">
              {subject.lessonCount} lekcji · {subject.taskCount} zadań
            </span>
          </summary>
          <div className="px-3 pb-3">
            <TopicTree nodes={subject.roots} />
          </div>
        </details>
      ))}
    </div>
  );
}

export default function MapaWymaganPage({
  searchParams,
}: {
  searchParams: Promise<{ komunikat?: string }>;
}) {
  return (
    <>
      <PageHeader
        title="Mapa wymagań"
        description="Wymagania CKE (Formuła 2023) i Twój stopień ich opanowania. Kolor wynika z ostatnich 20 odpowiedzi w dziale."
      />
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <Legend />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie mapy…</p>}>
        <Map_ />
      </Suspense>
    </>
  );
}
