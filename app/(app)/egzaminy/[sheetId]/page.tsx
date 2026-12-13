import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Md } from "@/components/markdown/md";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { AID_LABELS, parseAids } from "@/lib/exam/aids";
import { startExam } from "@/lib/exam/actions";
import { formatClock } from "@/lib/exam/clock";
import { passThreshold, pctOf } from "@/lib/exam/results";
import { serverNow } from "@/lib/exam/data";
import { createClient } from "@/lib/supabase/server";
import { formatDuration, formatPoints } from "@/lib/text/format";

export const metadata: Metadata = { title: "Arkusz egzaminacyjny" };

async function Start({
  params,
  searchParams,
}: {
  params: Promise<{ sheetId: string }>;
  searchParams: Promise<{ komunikat?: string }>;
}) {
  await connection();
  const id = z.uuid().safeParse((await params).sheetId);
  if (!id.success) notFound();
  const { komunikat } = await searchParams;

  const db = await createClient();
  const [{ data: sheet }, { data: tasks }, { data: attempts }] = await Promise.all([
    db
      .from("exam_sheets")
      .select(
        "id, title, year, session, duration_min, instructions, aids, source, subjects(name, level)",
      )
      .eq("id", id.data)
      .eq("published", true)
      .maybeSingle(),
    db.from("exam_sheet_tasks").select("part, tasks(max_points)").eq("sheet_id", id.data),
    db
      .from("attempts")
      .select("id, started_at, deadline_at, submitted_at, score, max_score")
      .eq("mode", "exam")
      .eq("exam_sheet_id", id.data)
      .order("started_at", { ascending: false }),
  ]);
  if (!sheet || !sheet.subjects) notFound();

  const maxPoints = (tasks ?? []).reduce(
    (s, t) => s + Number(t.tasks?.max_points ?? 0),
    0,
  );
  const parts = [...new Set((tasks ?? []).flatMap((t) => (t.part ? [t.part] : [])))];
  const aids = parseAids(sheet.aids);
  const threshold = passThreshold(sheet.subjects.level);
  const now = (await serverNow(db)).getTime();
  const open = (attempts ?? []).find((a) => !a.submitted_at);
  const openLeft = open?.deadline_at
    ? Math.max(0, (new Date(open.deadline_at).getTime() - now) / 1000)
    : 0;
  const history = (attempts ?? []).filter((a) => a.submitted_at);

  return (
    <>
      <PageHeader
        title={sheet.title}
        description={`${sheet.subjects.name} ${sheet.subjects.level}${sheet.year ? ` · ${sheet.year}` : ""}${sheet.session ? ` · ${sheet.session}` : ""}`}
      />
      {komunikat ? (
        <p role="alert" className="mb-4 rounded-md bg-red-500/15 px-3 py-2 text-sm">
          Nie udało się rozpocząć egzaminu. Spróbuj ponownie.
        </p>
      ) : null}

      <section
        aria-labelledby="instrukcja"
        className="space-y-5 rounded-xl border border-border bg-card p-5 md:p-6"
      >
        <h2 id="instrukcja" className="text-lg font-semibold">
          Instrukcja dla zdającego
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-foreground">Czas pracy</dt>
            <dd className="text-xl font-semibold">
              {formatDuration(sheet.duration_min * 60)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Liczba punktów</dt>
            <dd className="text-xl font-semibold">{formatPoints(maxPoints)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Liczba zadań</dt>
            <dd className="text-xl font-semibold">{tasks?.length ?? 0}</dd>
          </div>
        </dl>

        <div>
          <h3 className="mb-1 text-sm font-semibold">Dozwolone pomoce</h3>
          {aids.length > 0 ? (
            <ul className="list-disc pl-5 text-sm">
              {aids.map((a) => (
                <li key={a}>{AID_LABELS[a]}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Brak pomocy w aplikacji.</p>
          )}
        </div>

        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>
            Sprawdź, czy arkusz zawiera wszystkie zadania. Zadania możesz rozwiązywać w
            dowolnej kolejności.
          </li>
          {parts.length > 0 ? (
            <li>
              Arkusz ma kilka części ({parts.join(", ")}) rozwiązywanych w jednym bloku
              czasu.
            </li>
          ) : null}
          <li>
            Czas liczy serwer od chwili kliknięcia „Rozpoczynam”. Odświeżenie strony,
            zamknięcie karty ani zmiana komputera go nie zatrzymują.
          </li>
          <li>
            Odpowiedzi zapisują się automatycznie co 5 sekund. Możesz oznaczyć zadanie
            jako „wrócę do tego”.
          </li>
          <li>
            W trakcie egzaminu nie ma podpowiedzi ani poprawnych odpowiedzi — zobaczysz je
            po oddaniu arkusza.
          </li>
          <li>
            Po upływie czasu arkusz zostanie oddany automatycznie. Ostrzeżenia pojawią się
            przy 30, 10 i 5 minutach.
          </li>
          {threshold ? (
            <li>
              Aby zdać egzamin na poziomie podstawowym, trzeba uzyskać co najmniej{" "}
              {threshold}% punktów.
            </li>
          ) : null}
        </ol>
        {sheet.instructions ? <Md className="text-sm">{sheet.instructions}</Md> : null}

        {open ? (
          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-amber-500/10 p-4">
            <p className="text-sm">
              Masz rozpoczęty egzamin — pozostało <strong>{formatClock(openLeft)}</strong>
              .
            </p>
            <Link
              href={`/egzaminy/podejscie/${open.id}`}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Wróć do egzaminu
            </Link>
          </div>
        ) : (
          <form action={startExam}>
            <input type="hidden" name="sheetId" value={sheet.id} />
            <Button type="submit" size="lg">
              Rozpoczynam
            </Button>
          </form>
        )}
      </section>

      {history.length > 0 ? (
        <section aria-labelledby="historia" className="mt-8">
          <h2 id="historia" className="mb-3 text-lg font-semibold">
            Moje podejścia
          </h2>
          <ul className="space-y-2">
            {history.map((a) => {
              const pct = pctOf(Number(a.score ?? 0), Number(a.max_score ?? 0));
              const spent = Math.round(
                (new Date(a.submitted_at!).getTime() - new Date(a.started_at).getTime()) /
                  1000,
              );
              return (
                <li key={a.id}>
                  <Link
                    href={`/egzaminy/podejscie/${a.id}/wynik`}
                    className="flex flex-wrap items-center gap-x-4 rounded-xl border border-border bg-card px-4 py-3 text-sm hover:bg-accent"
                  >
                    <span>
                      {new Date(a.started_at).toLocaleString("pl-PL", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                    <span className="font-medium">
                      {formatPoints(Number(a.score ?? 0))} /{" "}
                      {formatPoints(Number(a.max_score ?? 0))} pkt ({pct}%)
                    </span>
                    <span className="ml-auto text-muted-foreground">
                      {formatDuration(spent)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export default function Page(props: {
  params: Promise<{ sheetId: string }>;
  searchParams: Promise<{ komunikat?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Start {...props} />
    </Suspense>
  );
}
