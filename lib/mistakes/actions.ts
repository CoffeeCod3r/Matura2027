"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MAX_TEST_SIZE, type TestConfig } from "@/lib/tests/config";

const InputSchema = z.object({ subjectId: z.uuid() });

/** „Powtórz błędy”: zakłada próbę z zadań, których termin powrotu minął (dla jednego przedmiotu). */
export async function startMistakesReview(formData: FormData): Promise<void> {
  const parsed = InputSchema.safeParse({ subjectId: formData.get("subjectId") });
  if (!parsed.success) redirect("/bledy");

  const db = await createClient();
  const { data: rows } = await db
    .from("mistakes")
    .select("task_id, due_at, tasks!inner(id, max_points, topics!inner(subject_id))")
    .eq("resolved", false)
    .lte("due_at", new Date().toISOString())
    .eq("tasks.topics.subject_id", parsed.data.subjectId)
    .order("due_at")
    .limit(MAX_TEST_SIZE);
  const tasks = (rows ?? []).flatMap((r) => (r.tasks ? [r.tasks] : []));
  if (tasks.length === 0) redirect("/bledy");

  const config: TestConfig = {
    feedback: "learn",
    difficulty: "any",
    topicIds: [],
    weak: false,
    count: tasks.length,
  };
  const { data: attempt, error } = await db
    .from("attempts")
    .insert({
      mode: "topic_test",
      subject_id: parsed.data.subjectId,
      topic_id: null,
      task_ids: tasks.map((t) => t.id),
      max_score: tasks.reduce((sum, t) => sum + Number(t.max_points), 0),
      config,
    })
    .select("id")
    .single();
  if (error || !attempt) redirect("/bledy");

  redirect(`/testy/${attempt.id}`);
}
