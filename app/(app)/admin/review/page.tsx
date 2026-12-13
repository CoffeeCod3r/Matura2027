import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Przegląd zadań" };

async function Queue({ searchParams }: { searchParams: Promise<{ gotowe?: string }> }) {
  await connection();
  await requireAdmin();
  const { gotowe } = await searchParams;

  const db = createAdminClient();
  const { data: tasks } = await db
    .from("tasks")
    .select(
      "id, external_id, type, max_points, review_notes, source_page, exam_sheets:source_sheet_id(id, title)",
    )
    .eq("needs_review", true)
    .order("external_id")
    .limit(500);

  const groups = new Map<string, { title: string; items: NonNullable<typeof tasks> }>();
  for (const t of tasks ?? []) {
    const key = t.exam_sheets?.id ?? "brak";
    const g = groups.get(key) ?? {
      title: t.exam_sheets?.title ?? "Bez arkusza",
      items: [],
    };
    g.items.push(t);
    groups.set(key, g);
  }

  return (
    <>
      {gotowe ? (
        <p
          role="status"
          className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm"
        >
          Przegląd zakończony — brak kolejnych zadań w tym arkuszu.
        </p>
      ) : null}
      {groups.size === 0 ? (
        <p className="text-muted-foreground">Brak zadań oznaczonych do przeglądu.</p>
      ) : (
        [...groups.values()].map((g) => (
          <section key={g.title} className="grid gap-2">
            <h2 className="text-lg font-semibold">
              {g.title}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ({g.items.length} do przeglądu)
              </span>
            </h2>
            <ul className="grid gap-2">
              {g.items.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/admin/review/${t.id}`}
                    className="block rounded-lg border p-3 transition-colors hover:bg-muted/50"
                  >
                    <span className="font-mono text-sm">{t.external_id}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {t.type} · {t.max_points} pkt
                      {t.source_page ? ` · str. ${t.source_page}` : ""}
                    </span>
                    {t.review_notes.length > 0 ? (
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {t.review_notes.join(" • ")}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

export default function ReviewQueuePage(props: {
  searchParams: Promise<{ gotowe?: string }>;
}) {
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Przegląd zadań"
        description="Zadania z arkuszy CKE oznaczone jako niepewne (needs_review)."
      />
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Queue searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
