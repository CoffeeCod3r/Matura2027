import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ReviewForm } from "@/components/admin/review-form";
import { PageHeader } from "@/components/layout/page-header";
import { TaskReadOnly } from "@/components/tasks/task-readonly";
import { requireAdmin } from "@/lib/admin/guard";
import { parseTaskPayload } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { emptyResponse } from "@/lib/tasks/response";
import { toRenderable } from "@/lib/tasks/types";

export const metadata: Metadata = { title: "Poprawianie zadania" };

type Props = {
  params: Promise<{ taskId: string }>;
  searchParams: Promise<{ pdf?: string }>;
};

async function Review({ params, searchParams }: Props) {
  await connection();
  await requireAdmin();
  const id = z.uuid().safeParse((await params).taskId);
  if (!id.success) notFound();
  const { pdf } = await searchParams;

  const db = createAdminClient();
  const { data: task } = await db
    .from("tasks")
    .select(
      "id, external_id, type, content, answer_key, max_points, topic_id, explanation, published, needs_review, review_notes, source_page, rules_page, source_sheet_id, topics(subject_id)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (!task) notFound();

  const [{ data: sheet }, { data: topics }] = await Promise.all([
    task.source_sheet_id
      ? db
          .from("exam_sheets")
          .select("title, sheet_pdf, rules_pdf")
          .eq("id", task.source_sheet_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    db
      .from("topics")
      .select("id, cke_code, title")
      .eq("subject_id", task.topics?.subject_id ?? "")
      .order("cke_code"),
  ]);

  const showRules = pdf === "zasady" && sheet?.rules_pdf;
  const path = showRules ? sheet.rules_pdf : sheet?.sheet_pdf;
  const page = showRules ? task.rules_page : task.source_page;
  let pdfUrl: string | null = null;
  if (path) {
    const { data } = await db.storage.from("sheet-pdfs").createSignedUrl(path, 3600);
    if (data?.signedUrl) pdfUrl = `${data.signedUrl}#page=${page ?? 1}`;
  }

  let renderable: ReturnType<typeof toRenderable> | null = null;
  try {
    const payload = parseTaskPayload({
      type: task.type,
      content: task.content,
      answer_key: task.answer_key,
    });
    renderable = toRenderable(task.id, payload, Number(task.max_points));
  } catch {
    renderable = null;
  }
  const preview = renderable ? (
    <TaskReadOnly task={renderable} value={emptyResponse(renderable)} />
  ) : (
    <p className="text-sm text-destructive">
      Zapisana treść nie przechodzi walidacji — popraw JSON.
    </p>
  );

  const tab = (
    label: string,
    value: string | undefined,
    active: boolean,
    disabled = false,
  ) =>
    disabled ? (
      <span className="rounded-md px-3 py-1 text-sm text-muted-foreground/50">
        {label}
      </span>
    ) : (
      <Link
        href={value ? `?pdf=${value}` : "?"}
        aria-current={active ? "page" : undefined}
        className={`rounded-md px-3 py-1 text-sm ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
      >
        {label}
      </Link>
    );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={task.external_id ?? "Zadanie"}
        description={sheet?.title ?? "Zadanie bez arkusza"}
      />
      <p className="text-sm">
        <Link href="/admin/review" className="underline underline-offset-4">
          ← Kolejka przeglądu
        </Link>
      </p>
      {task.review_notes.length > 0 ? (
        <ul className="grid gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          {task.review_notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Podgląd PDF" className="grid content-start gap-2">
          <div className="flex gap-1">
            {tab("Arkusz", undefined, !showRules)}
            {tab("Zasady oceniania", "zasady", Boolean(showRules), !sheet?.rules_pdf)}
          </div>
          {pdfUrl ? (
            <iframe
              key={pdfUrl}
              src={pdfUrl}
              title="Podgląd PDF"
              className="h-[75vh] w-full rounded-lg border bg-white"
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Brak pliku PDF dla tego zadania.
            </p>
          )}
        </section>

        <section aria-label="Edycja" className="grid content-start gap-6">
          <ReviewForm
            key={task.id}
            task={{
              id: task.id,
              type: task.type,
              content: JSON.stringify(task.content, null, 2),
              answerKey: JSON.stringify(task.answer_key, null, 2),
              maxPoints: Number(task.max_points),
              topicId: task.topic_id,
              explanation: task.explanation ?? "",
              published: task.published,
            }}
            topics={(topics ?? []).map((t) => ({
              id: t.id,
              label: `${t.cke_code} — ${t.title}`,
            }))}
          />
          <div className="grid gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Podgląd zadania
            </h2>
            <div className="rounded-lg border p-4">{preview}</div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function ReviewTaskPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Review {...props} />
    </Suspense>
  );
}
