import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Play } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  countResolvedMistakes,
  getOpenMistakes,
  type MistakeItem,
} from "@/lib/mistakes/data";
import { startMistakesReview } from "@/lib/mistakes/actions";
import { formatDue, MISTAKE_CLEAR_STREAK } from "@/lib/mistakes/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Zeszyt błędów" };

function Row({ item, now }: { item: MistakeItem; now: Date }) {
  const due = new Date(item.dueAt);
  const isDue = due.getTime() <= now.getTime();
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <p className="line-clamp-2">{item.prompt}</p>
      <p className="mt-2 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span>{item.topic}</span>
        <span>błędów: {item.timesMissed}</span>
        <span>
          poprawnych z rzędu: {item.streak}/{MISTAKE_CLEAR_STREAK}
        </span>
        <span className={isDue ? "font-medium text-amber-500" : undefined}>
          powrót: {formatDue(due, now)}
        </span>
      </p>
    </li>
  );
}

async function Notebook() {
  await connection();
  const db = await createClient();
  const [items, resolved] = await Promise.all([
    getOpenMistakes(db),
    countResolvedMistakes(db),
  ]);
  const now = new Date();
  const due = items.filter((i) => new Date(i.dueAt).getTime() <= now.getTime());
  const later = items.filter((i) => new Date(i.dueAt).getTime() > now.getTime());

  const bySubject = new Map<string, { name: string; count: number }>();
  for (const item of due) {
    const entry = bySubject.get(item.subjectId) ?? { name: item.subject, count: 0 };
    entry.count += 1;
    bySubject.set(item.subjectId, entry);
  }

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="dzis"
        className="rounded-xl border border-border bg-card p-4 md:p-6"
      >
        <h2 id="dzis" className="text-lg font-semibold">
          Do powtórki dziś: {due.length}
        </h2>
        {bySubject.size === 0 ? (
          <p className="mt-2 text-muted-foreground">
            {items.length === 0
              ? "Zeszyt jest pusty — błędy z testów i egzaminów pojawią się tu automatycznie."
              : "Nic na dziś. Najbliższe powroty widać poniżej."}
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {[...bySubject.entries()].map(([subjectId, { name, count }]) => (
              <form key={subjectId} action={startMistakesReview}>
                <input type="hidden" name="subjectId" value={subjectId} />
                <Button type="submit" size="lg">
                  <Play aria-hidden /> {name} ({count})
                </Button>
              </form>
            ))}
          </div>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          Zadanie wraca po 1, 3 i 7 dniach; po {MISTAKE_CLEAR_STREAK} poprawnych
          odpowiedziach z rzędu znika z zeszytu. Rozwiązanych dotąd: {resolved}.
        </p>
      </section>

      {due.length > 0 ? (
        <section aria-labelledby="zalegle">
          <h2 id="zalegle" className="mb-3 text-lg font-semibold">
            Czekają na powtórkę
          </h2>
          <ul className="space-y-2">
            {due.map((item) => (
              <Row key={item.id} item={item} now={now} />
            ))}
          </ul>
        </section>
      ) : null}

      {later.length > 0 ? (
        <section aria-labelledby="pozniej">
          <h2 id="pozniej" className="mb-3 text-lg font-semibold">
            Zaplanowane
          </h2>
          <ul className="space-y-2">
            {later.map((item) => (
              <Row key={item.id} item={item} now={now} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader
        title="Zeszyt błędów"
        description="Każde źle rozwiązane zadanie wraca w kolejnych dniach, aż opanujesz je na stałe."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Notebook />
      </Suspense>
    </>
  );
}
