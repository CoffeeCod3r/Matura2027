import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TestSetupForm, type SetupSubject } from "@/components/tests/test-setup-form";
import { getMapData } from "@/lib/curriculum/queries";
import { flattenForSelect } from "@/lib/curriculum/tree";
import { createClient } from "@/lib/supabase/server";
import { formatPoints } from "@/lib/text/format";

export const metadata: Metadata = { title: "Testy" };

const MESSAGES: Record<string, string> = {
  "brak-zadan":
    "Nie znaleziono zadań spełniających te kryteria. Zmień działy lub poziom trudności.",
  "brak-slabych":
    "Nie ma jeszcze danych o słabych działach. Rozwiąż najpierw kilka zadań albo wybierz działy ręcznie.",
  blad: "Nie udało się utworzyć testu. Spróbuj ponownie.",
};

async function Notice({
  searchParams,
}: {
  searchParams: Promise<{ komunikat?: string }>;
}) {
  const { komunikat } = await searchParams;
  const text = komunikat ? MESSAGES[komunikat] : undefined;
  return text ? (
    <p role="alert" className="mb-4 rounded-md bg-amber-500/15 px-3 py-2 text-sm">
      {text}
    </p>
  ) : null;
}

async function Setup() {
  await connection();
  const db = await createClient();
  const [tree, attempts] = await Promise.all([
    getMapData(db),
    db
      .from("attempts")
      .select(
        "id, started_at, submitted_at, score, max_score, subjects(name, level), topics(title)",
      )
      .order("started_at", { ascending: false })
      .limit(5),
  ]);

  const subjects: SetupSubject[] = tree.map((s) => ({
    id: s.id,
    name: s.name,
    level: s.level,
    taskCount: s.taskCount,
    topics: flattenForSelect(s.roots),
  }));

  return (
    <div className="space-y-10">
      <section
        aria-labelledby="nowy-test"
        className="rounded-xl border border-border bg-card p-4 md:p-6"
      >
        <h2 id="nowy-test" className="mb-4 text-lg font-semibold">
          Nowy test tematyczny
        </h2>
        <TestSetupForm subjects={subjects} />
      </section>

      {attempts.data?.length ? (
        <section aria-labelledby="ostatnie">
          <h2 id="ostatnie" className="mb-3 text-lg font-semibold">
            Ostatnie testy
          </h2>
          <ul className="space-y-2">
            {attempts.data.map((a) => (
              <li key={a.id}>
                <Link
                  href={a.submitted_at ? `/testy/${a.id}/wynik` : `/testy/${a.id}`}
                  className="flex flex-wrap items-center gap-x-3 rounded-xl border border-border bg-card px-4 py-3 text-sm transition-colors hover:bg-accent"
                >
                  <span className="font-medium">
                    {a.subjects?.name} {a.subjects?.level}
                    {a.topics?.title ? ` · ${a.topics.title}` : ""}
                  </span>
                  <span className="ml-auto text-muted-foreground">
                    {a.submitted_at
                      ? `${formatPoints(Number(a.score ?? 0))} / ${formatPoints(Number(a.max_score ?? 0))} pkt`
                      : "w toku — kontynuuj"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function TestyPage({
  searchParams,
}: {
  searchParams: Promise<{ komunikat?: string }>;
}) {
  return (
    <>
      <PageHeader
        title="Testy"
        description="Wybierz przedmiot, działy, liczbę zadań i trudność. W trybie nauki zobaczysz odpowiedź po każdym zadaniu."
      />
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Setup />
      </Suspense>
    </>
  );
}
