"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { collectDescendantIds } from "@/lib/curriculum/tree";
import { createClient } from "@/lib/supabase/server";
import { TOPIC_TEST_SIZE, pickRandom } from "./pick";

const InputSchema = z.object({ topicId: z.uuid() });

/** „Sprawdź się”: losuje 5 zadań z działu (z poddziałami), zakłada próbę topic_test i przechodzi do niej. */
export async function startTopicTest(formData: FormData): Promise<void> {
  const parsed = InputSchema.safeParse({ topicId: formData.get("topicId") });
  if (!parsed.success) redirect("/mapa-wymagan");

  const supabase = await createClient();
  const { data: topic } = await supabase
    .from("topics")
    .select("id, subject_id")
    .eq("id", parsed.data.topicId)
    .maybeSingle();
  if (!topic) redirect("/mapa-wymagan");

  const { data: subjectTopics } = await supabase
    .from("topics")
    .select("id, parent_id")
    .eq("subject_id", topic.subject_id);
  const ids = collectDescendantIds(topic.id, subjectTopics ?? []);

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, max_points")
    .in("topic_id", ids);
  const picked = pickRandom(tasks ?? [], TOPIC_TEST_SIZE);
  if (picked.length === 0) redirect("/mapa-wymagan?komunikat=brak-zadan");

  const { data: attempt, error } = await supabase
    .from("attempts")
    .insert({
      mode: "topic_test",
      subject_id: topic.subject_id,
      topic_id: topic.id,
      task_ids: picked.map((t) => t.id),
      max_score: picked.reduce((sum, t) => sum + Number(t.max_points), 0),
      config: {
        feedback: "learn",
        difficulty: "any",
        topicIds: [topic.id],
        weak: false,
        count: TOPIC_TEST_SIZE,
      },
    })
    .select("id")
    .single();
  if (error || !attempt) redirect("/mapa-wymagan?komunikat=blad");

  redirect(`/testy/${attempt.id}`);
}
