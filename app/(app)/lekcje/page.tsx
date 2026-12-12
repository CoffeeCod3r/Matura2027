import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lekcje" };

async function LessonList() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      "slug, title, est_minutes, topics(cke_code, title, subjects(name, level, position))",
    )
    .eq("published", true)
    .order("position");
  if (error) throw new Error(error.message);

  if (!data?.length) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-muted-foreground">
        Brak lekcji. Dodaj pliki MDX do <code>content/lessons</code> i uruchom{" "}
        <code>npm run db:import</code>.
      </p>
    );
  }

  const groups = new Map<
    string,
    { name: string; position: number; lessons: typeof data }
  >();
  for (const lesson of data) {
    const s = lesson.topics?.subjects;
    const key = s ? `${s.name} ${s.level}` : "Inne";
    const group = groups.get(key) ?? {
      name: key,
      position: s?.position ?? 99,
      lessons: [],
    };
    group.lessons.push(lesson);
    groups.set(key, group);
  }

  return (
    <div className="space-y-8">
      {[...groups.values()]
        .sort((a, b) => a.position - b.position)
        .map((group) => (
          <section key={group.name} aria-label={group.name}>
            <h2 className="mb-3 text-lg font-medium">{group.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {group.lessons.map((l) => (
                <li key={l.slug}>
                  <Link
                    href={`/lekcje/${l.slug}`}
                    className="block rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent"
                  >
                    <span className="block font-medium">{l.title}</span>
                    <span className="text-sm text-muted-foreground">
                      {l.topics?.cke_code} {l.topics?.title}
                      {l.est_minutes ? ` · ok. ${l.est_minutes} min` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

export default function LekcjePage() {
  return (
    <>
      <PageHeader
        title="Lekcje"
        description="Teoria do każdego wymagania w formie krótkich lekcji."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <LessonList />
      </Suspense>
    </>
  );
}
