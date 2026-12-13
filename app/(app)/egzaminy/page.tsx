import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Clock, ListChecks } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { pctOf } from "@/lib/exam/results";
import { serverNow } from "@/lib/exam/data";
import { createClient } from "@/lib/supabase/server";
import { formatPoints } from "@/lib/text/format";

export const metadata: Metadata = { title: "Egzaminy" };

type Search = { przedmiot?: string; poziom?: string; rok?: string };

const FIELD = "border-input bg-background h-10 rounded-lg border px-3 text-sm";

async function Sheets({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const filters = await searchParams;
  const db = await createClient();

  const [{ data: sheets }, { data: sheetTasks }, { data: attempts }] = await Promise.all([
    db
      .from("exam_sheets")
      .select(
        "id, title, year, session, duration_min, source, subjects(slug, name, level, position)",
      )
      .eq("published", true),
    db.from("exam_sheet_tasks").select("sheet_id, tasks(max_points)"),
    db
      .from("attempts")
      .select(
        "id, exam_sheet_id, submitted_at, deadline_at, started_at, score, max_score",
      )
      .eq("mode", "exam")
      .order("started_at", { ascending: false }),
  ]);

  const points = new Map<string, { count: number; max: number }>();
  for (const row of sheetTasks ?? []) {
    const entry = points.get(row.sheet_id) ?? { count: 0, max: 0 };
    entry.count += 1;
    entry.max += Number(row.tasks?.max_points ?? 0);
    points.set(row.sheet_id, entry);
  }

  const all = (sheets ?? []).filter((s) => s.subjects);
  const years = [...new Set(all.flatMap((s) => (s.year ? [s.year] : [])))].sort(
    (a, b) => b - a,
  );
  const subjects = [
    ...new Map(all.map((s) => [s.subjects!.slug, s.subjects!])).values(),
  ].sort((a, b) => a.position - b.position);

  const visible = all
    .filter(
      (s) =>
        (!filters.przedmiot || s.subjects!.slug === filters.przedmiot) &&
        (!filters.poziom || s.subjects!.level === filters.poziom) &&
        (!filters.rok || String(s.year) === filters.rok),
    )
    .sort(
      (a, b) =>
        a.subjects!.position - b.subjects!.position ||
        (b.year ?? 0) - (a.year ?? 0) ||
        a.title.localeCompare(b.title, "pl"),
    );

  const now = (await serverNow(db)).getTime();
  return (
    <div className="space-y-6">
      <form
        method="get"
        className="flex flex-wrap items-end gap-3"
        aria-label="Filtry arkuszy"
      >
        <label className="space-y-1 text-sm">
          <span className="font-medium">Przedmiot</span>
          <select
            name="przedmiot"
            defaultValue={filters.przedmiot ?? ""}
            className={`${FIELD} block`}
          >
            <option value="">Wszystkie</option>
            {subjects.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name} {s.level}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Poziom</span>
          <select
            name="poziom"
            defaultValue={filters.poziom ?? ""}
            className={`${FIELD} block`}
          >
            <option value="">Wszystkie</option>
            <option value="PP">Podstawowy</option>
            <option value="PR">Rozszerzony</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Rok</span>
          <select
            name="rok"
            defaultValue={filters.rok ?? ""}
            className={`${FIELD} block`}
          >
            <option value="">Wszystkie</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline" className="h-10">
          Filtruj
        </Button>
        {filters.przedmiot || filters.poziom || filters.rok ? (
          <Link href="/egzaminy" className="self-center text-sm text-primary underline">
            Wyczyść
          </Link>
        ) : null}
      </form>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Brak arkuszy spełniających kryteria. Arkusze dodajesz w{" "}
          <code>content/exams/</code> i wczytujesz przez <code>npm run db:import</code>.
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {visible.map((sheet) => {
            const mine = (attempts ?? []).filter((a) => a.exam_sheet_id === sheet.id);
            const open = mine.find(
              (a) =>
                !a.submitted_at &&
                a.deadline_at &&
                new Date(a.deadline_at).getTime() > now,
            );
            const done = mine.filter((a) => a.submitted_at);
            const best = done.length
              ? Math.max(
                  ...done.map((a) =>
                    pctOf(Number(a.score ?? 0), Number(a.max_score ?? 0)),
                  ),
                )
              : null;
            const info = points.get(sheet.id);
            return (
              <li
                key={sheet.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div>
                  <p className="text-xs text-muted-foreground">
                    {sheet.subjects!.name} {sheet.subjects!.level}
                    {sheet.year ? ` · ${sheet.year}` : ""}
                    {sheet.session ? ` · ${sheet.session}` : ""}
                  </p>
                  <h2 className="text-lg font-semibold">
                    <Link href={`/egzaminy/${sheet.id}`} className="hover:underline">
                      {sheet.title}
                    </Link>
                  </h2>
                </div>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-4" aria-hidden /> {sheet.duration_min} min
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ListChecks className="size-4" aria-hidden /> {info?.count ?? 0} zadań
                    · {formatPoints(info?.max ?? 0)} pkt
                  </span>
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-3 text-sm">
                  {open ? (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                      w toku
                    </span>
                  ) : null}
                  <span className="text-muted-foreground">
                    {done.length > 0
                      ? `Podejść: ${done.length} · najlepszy wynik ${best}%`
                      : "Jeszcze nie rozwiązywany"}
                  </span>
                  <Link
                    href={`/egzaminy/${sheet.id}`}
                    className="ml-auto font-medium text-primary underline"
                  >
                    {open ? "Wróć do egzaminu" : "Otwórz"}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function EgzaminyPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  return (
    <>
      <PageHeader
        title="Egzaminy"
        description="Pełne arkusze na czas, tak jak na prawdziwej maturze: bez podpowiedzi, z odliczaniem czasu liczonym na serwerze."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Sheets searchParams={searchParams} />
      </Suspense>
    </>
  );
}
