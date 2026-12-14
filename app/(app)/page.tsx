import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Layers, NotebookPen } from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";
import { PageHeader } from "@/components/layout/page-header";
import { getReviewSummary } from "@/lib/flashcards/data";
import { NAV_ITEMS } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";
import { SUBJECTS } from "@/lib/subjects";

async function TodayReview() {
  await connection();
  const summary = await getReviewSummary(await createClient());
  const cards = summary.cardsDue + summary.cardsNew;
  const total = cards + summary.mistakesDue;
  return (
    <section
      aria-labelledby="powtorka"
      className="mb-8 rounded-xl border border-border bg-card p-4 md:p-6"
    >
      <h2 id="powtorka" className="text-lg font-medium">
        Do powtórki dziś:{" "}
        <span className={total > 0 ? "text-amber-500" : "text-emerald-500"}>{total}</span>
      </h2>
      {total === 0 ? (
        <p className="mt-1 text-muted-foreground">Wszystko powtórzone — dobra robota.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-3">
          <li>
            <Link
              href="/fiszki"
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 hover:bg-accent"
            >
              <Layers className="size-4 text-primary" aria-hidden /> Fiszki: {cards}
            </Link>
          </li>
          <li>
            <Link
              href="/bledy"
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 hover:bg-accent"
            >
              <NotebookPen className="size-4 text-primary" aria-hidden /> Błędy:{" "}
              {summary.mistakesDue}
            </Link>
          </li>
        </ul>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const sections = NAV_ITEMS.filter((item) => item.href !== "/");

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Witaj w Maturatorze — Twój nauczyciel na drodze do matury 2027."
      />

      <LogoutButton className="mb-6 md:hidden" />

      <Suspense fallback={null}>
        <TodayReview />
      </Suspense>

      <section aria-labelledby="przedmioty" className="mb-8">
        <h2 id="przedmioty" className="mb-3 text-lg font-medium">
          Przedmioty
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(SUBJECTS).map(([slug, { name, level }]) => (
            <li
              key={slug}
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
            >
              <span className="font-medium">{name}</span>
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                {level}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="sekcje">
        <h2 id="sekcje" className="mb-3 text-lg font-medium">
          Przejdź do
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {sections.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex h-full gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent"
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="text-sm text-muted-foreground">{description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
