import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { TestRunner } from "@/components/tests/test-runner";
import { createClient } from "@/lib/supabase/server";
import { parseAttemptConfig } from "@/lib/tests/config";
import { toLoadedTask } from "@/lib/tests/data";
import { toRenderable } from "@/lib/tasks/types";

export const metadata: Metadata = { title: "Test tematyczny" };

async function Attempt({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const parsed = z.uuid().safeParse((await params).attemptId);
  if (!parsed.success) notFound();

  const db = await createClient();
  const { data: attempt } = await db
    .from("attempts")
    .select("id, task_ids, submitted_at, config, subjects(name, level)")
    .eq("id", parsed.data)
    .maybeSingle();
  if (!attempt) notFound();
  if (attempt.submitted_at) redirect(`/testy/${attempt.id}/wynik`);

  const [{ data: rows }, { data: answers }] = await Promise.all([
    db
      .from("tasks")
      .select("id, type, content, answer_key, max_points, explanation")
      .in("id", attempt.task_ids),
    db.from("answers").select("task_id").eq("attempt_id", attempt.id),
  ]);

  // klucz odpowiedzi jest walidowany tutaj, ale do klienta trafia tylko content
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  const tasks = attempt.task_ids.flatMap((id) => {
    const row = byId.get(id);
    const loaded = row ? toLoadedTask(row) : null;
    return loaded ? [toRenderable(loaded.id, loaded.payload, loaded.maxPoints)] : [];
  });
  if (tasks.length === 0) notFound();

  const answered = new Set((answers ?? []).map((a) => a.task_id));
  const firstOpen = tasks.findIndex((t) => !answered.has(t.id));
  const startIndex = firstOpen === -1 ? tasks.length - 1 : firstOpen;
  const config = parseAttemptConfig(attempt.config);

  return (
    <>
      <PageHeader
        title="Test"
        description={`${attempt.subjects?.name ?? ""} ${attempt.subjects?.level ?? ""} · tryb ${config.feedback === "learn" ? "nauki" : "testu"}`.trim()}
      />
      <TestRunner
        attemptId={attempt.id}
        feedback={config.feedback}
        tasks={tasks}
        startIndex={startIndex}
      />
    </>
  );
}

export default function AttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Attempt params={params} />
    </Suspense>
  );
}
