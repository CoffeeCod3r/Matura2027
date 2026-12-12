"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { collectDescendantIds } from "@/lib/curriculum/tree";
import { createClient } from "@/lib/supabase/server";
import {
  DifficultySchema,
  FeedbackModeSchema,
  MAX_TEST_SIZE,
  pickWeakTopics,
  selectTasks,
  type TestConfig,
} from "./config";
import { fetchAll } from "./data";

const FormSchema = z.object({
  subjectId: z.uuid(),
  topicIds: z.array(z.uuid()),
  weak: z.boolean(),
  count: z.coerce.number().int().min(1).max(MAX_TEST_SIZE),
  difficulty: DifficultySchema,
  feedback: FeedbackModeSchema,
});

const back = (code: string): never => redirect(`/testy?komunikat=${code}`);

/** Tworzy test wg wyboru użytkownika (przedmiot, działy / słabe działy, liczba, trudność, tryb). */
export async function createTest(formData: FormData): Promise<void> {
  const parsed = FormSchema.safeParse({
    subjectId: formData.get("subjectId"),
    topicIds: formData.getAll("topicIds"),
    weak: formData.get("weak") === "on",
    count: formData.get("count"),
    difficulty: formData.get("difficulty"),
    feedback: formData.get("feedback"),
  });
  if (!parsed.success) return back("blad");
  const form = parsed.data;

  const db = await createClient();
  const topics = await fetchAll((from, to) =>
    db
      .from("topics")
      .select("id, parent_id")
      .eq("subject_id", form.subjectId)
      .range(from, to),
  );
  if (topics.length === 0) return back("blad");
  const inSubject = new Set(topics.map((t) => t.id));

  // 1. które działy (z poddziałami) wchodzą w grę
  let rootIds: string[];
  if (form.weak) {
    const mastery = await fetchAll((from, to) =>
      db.from("topic_mastery").select("topic_id, mastery_pct").range(from, to),
    );
    const counts = await fetchAll((from, to) =>
      db.from("topic_content_counts").select("topic_id, task_count").range(from, to),
    );
    const hasTasks = new Set(
      counts.filter((c) => (c.task_count ?? 0) > 0 && c.topic_id).map((c) => c.topic_id!),
    );
    rootIds = pickWeakTopics(
      mastery.flatMap((m) =>
        m.topic_id && m.mastery_pct !== null && inSubject.has(m.topic_id)
          ? [{ topic_id: m.topic_id, mastery_pct: Number(m.mastery_pct) }]
          : [],
      ),
      hasTasks,
    );
    if (rootIds.length === 0) return back("brak-slabych");
  } else {
    rootIds = form.topicIds.filter((id) => inSubject.has(id));
  }
  const scope = new Set(
    (rootIds.length > 0 ? rootIds : topics.map((t) => t.id)).flatMap((id) =>
      collectDescendantIds(id, topics),
    ),
  );

  // 2. kandydaci (zadania tego przedmiotu) i to, co użytkownik już widział
  const candidates = (
    await fetchAll((from, to) =>
      db
        .from("tasks")
        .select("id, topic_id, difficulty, max_points, topics!inner(subject_id)")
        .eq("topics.subject_id", form.subjectId)
        .range(from, to),
    )
  ).filter((t) => scope.has(t.topic_id));

  const seen = new Set(
    (
      await fetchAll((from, to) => db.from("answers").select("task_id").range(from, to))
    ).map((a) => a.task_id),
  );

  const picked = selectTasks(
    candidates,
    { count: form.count, difficulty: form.difficulty },
    seen,
  );
  if (picked.length === 0) return back("brak-zadan");

  const config: TestConfig = {
    feedback: form.feedback,
    difficulty: form.difficulty,
    topicIds: rootIds,
    weak: form.weak,
    count: form.count,
  };

  const { data: attempt, error } = await db
    .from("attempts")
    .insert({
      mode: "topic_test",
      subject_id: form.subjectId,
      topic_id: rootIds.length === 1 ? rootIds[0]! : null,
      task_ids: picked.map((t) => t.id),
      max_score: picked.reduce((sum, t) => sum + Number(t.max_points), 0),
      config,
    })
    .select("id")
    .single();
  if (error || !attempt) return back("blad");

  redirect(`/testy/${attempt.id}`);
}
