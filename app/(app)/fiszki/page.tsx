import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Play, Plus, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  getDeckOverview,
  getReviewSummary,
  DAILY_NEW_LIMIT,
} from "@/lib/flashcards/data";
import type { DeckNode } from "@/lib/flashcards/decks";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fiszki" };

function Counts({ due, fresh, total }: { due: number; fresh: number; total: number }) {
  return (
    <span className="flex shrink-0 gap-3 text-sm tabular-nums">
      <span
        className={due > 0 ? "font-semibold text-amber-500" : "text-muted-foreground"}
      >
        {due} do powtórki
      </span>
      <span className="text-muted-foreground">{fresh} nowych</span>
      <span className="hidden text-muted-foreground sm:inline">{total} razem</span>
    </span>
  );
}

function DeckRow({ node }: { node: DeckNode }) {
  const { topic, counts } = node;
  return (
    <li>
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 hover:bg-accent"
        style={{ paddingLeft: `${0.75 + node.depth * 1.25}rem` }}
      >
        <Link href={`/fiszki/talia/${topic.id}`} className="min-w-0 flex-1 font-medium">
          {topic.cke_code ? `${topic.cke_code} ` : ""}
          {topic.title}
        </Link>
        <Counts due={counts.due} fresh={counts.new} total={counts.total} />
        <Link
          href={`/fiszki/nauka?dzial=${topic.id}`}
          className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
          aria-label={`Ucz się: ${topic.title}`}
        >
          <Play aria-hidden /> Ucz się
        </Link>
      </div>
      {node.children.length ? (
        <ul>
          {node.children.map((child) => (
            <DeckRow key={child.topic.id} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

async function Overview() {
  await connection();
  const db = await createClient();
  const [subjects, summary] = await Promise.all([
    getDeckOverview(db),
    getReviewSummary(db),
  ]);
  const withCards = subjects.filter((s) => s.counts.total > 0);
  const studyNow = summary.cardsDue + summary.cardsNew;

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="dzis"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 md:p-6"
      >
        <div>
          <h2 id="dzis" className="text-lg font-semibold">
            Na dziś
          </h2>
          <p className="text-muted-foreground">
            {summary.cardsDue} zaległych, {summary.cardsNew} nowych (limit{" "}
            {DAILY_NEW_LIMIT} dziennie).
          </p>
        </div>
        {studyNow > 0 ? (
          <Link href="/fiszki/nauka" className={cn(buttonVariants({ size: "lg" }))}>
            <Play aria-hidden /> Zacznij naukę ({studyNow})
          </Link>
        ) : (
          <p className="font-medium text-emerald-500">
            Wszystko powtórzone — wróć jutro.
          </p>
        )}
      </section>

      {withCards.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-muted-foreground">
          Nie masz jeszcze żadnych fiszek. Dodaj pierwszą albo zaimportuj plik CSV/JSON.
        </p>
      ) : (
        withCards.map((subject) => (
          <section key={subject.id} aria-labelledby={`p-${subject.slug}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id={`p-${subject.slug}`} className="text-lg font-semibold">
                {subject.name}{" "}
                <span className="text-sm text-muted-foreground">{subject.level}</span>
              </h2>
              <div className="flex items-center gap-3">
                <Counts
                  due={subject.counts.due}
                  fresh={subject.counts.new}
                  total={subject.counts.total}
                />
                <Link
                  href={`/fiszki/nauka?przedmiot=${subject.id}`}
                  className={cn(buttonVariants({ size: "sm" }))}
                >
                  <Play aria-hidden /> Ucz się
                </Link>
              </div>
            </div>
            <ul className="rounded-xl border border-border bg-card p-1">
              {subject.decks.map((node) => (
                <DeckRow key={node.topic.id} node={node} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader
        title="Fiszki"
        description="Powtórki rozłożone w czasie algorytmem FSRS: najpierw zaległe, potem nowe."
      >
        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/fiszki/dodaj"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Plus aria-hidden /> Dodaj fiszkę
          </Link>
          <Link
            href="/fiszki/import"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Upload aria-hidden /> Import CSV/JSON
          </Link>
        </div>
      </PageHeader>
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Overview />
      </Suspense>
    </>
  );
}
