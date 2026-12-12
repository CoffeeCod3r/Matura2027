import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildTopicTree, type LessonRef, type TopicNode } from "./tree";

export type SubjectTree = {
  id: string;
  slug: string;
  name: string;
  level: string;
  roots: TopicNode[];
  lessonCount: number;
  taskCount: number;
};

/** Pobiera wszystko, czego potrzebuje mapa wymagań (RLS: dane bieżącego użytkownika). */
export async function getMapData(db: SupabaseClient<Database>): Promise<SubjectTree[]> {
  const [subjects, topics, lessons, counts, mastery] = await Promise.all([
    db.from("subjects").select("id, slug, name, level").order("position"),
    db
      .from("topics")
      .select("id, subject_id, parent_id, cke_code, title, position, needs_verification")
      .limit(5000),
    db
      .from("lessons")
      .select("slug, title, position, topic_id")
      .eq("published", true)
      .limit(5000),
    db
      .from("topic_content_counts")
      .select("topic_id, lesson_count, task_count")
      .limit(5000),
    db.from("topic_mastery").select("topic_id, mastery_pct").limit(5000),
  ]);

  for (const result of [subjects, topics, lessons, counts, mastery]) {
    if (result.error) throw new Error(result.error.message);
  }

  const lessonsByTopic = new Map<string, LessonRef[]>();
  for (const l of lessons.data ?? []) {
    lessonsByTopic.set(l.topic_id, [...(lessonsByTopic.get(l.topic_id) ?? []), l]);
  }
  const ownCounts = new Map(
    (counts.data ?? []).flatMap((c) =>
      c.topic_id
        ? [
            [
              c.topic_id,
              { lessons: c.lesson_count ?? 0, tasks: c.task_count ?? 0 },
            ] as const,
          ]
        : [],
    ),
  );
  const masteryMap = new Map(
    (mastery.data ?? []).flatMap((m) =>
      m.topic_id && m.mastery_pct !== null
        ? [[m.topic_id, Number(m.mastery_pct)] as const]
        : [],
    ),
  );

  return (subjects.data ?? []).map((s) => {
    const roots = buildTopicTree({
      topics: (topics.data ?? []).filter((t) => t.subject_id === s.id),
      lessonsByTopic,
      ownCounts,
      mastery: masteryMap,
    });
    return {
      ...s,
      roots,
      lessonCount: roots.reduce((n, r) => n + r.lessonCount, 0),
      taskCount: roots.reduce((n, r) => n + r.taskCount, 0),
    };
  });
}
