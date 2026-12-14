import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

type Db = SupabaseClient<Database>;

export type MistakeItem = {
  id: string;
  taskId: string;
  prompt: string;
  topic: string;
  subjectId: string;
  subject: string;
  timesMissed: number;
  streak: number;
  step: number;
  dueAt: string;
  resolved: boolean;
};

function promptOf(content: unknown): string {
  if (content && typeof content === "object" && "prompt" in content) {
    const prompt = (content as { prompt: unknown }).prompt;
    if (typeof prompt === "string") return prompt.replace(/\s+/g, " ").trim();
  }
  return "(zadanie bez treści polecenia)";
}

/** Otwarte wpisy zeszytu błędów (najpierw te z terminem) wraz z opisem zadania. */
export async function getOpenMistakes(db: Db): Promise<MistakeItem[]> {
  const { data, error } = await db
    .from("mistakes")
    .select(
      "id, task_id, times_missed, streak, step, due_at, resolved, tasks!inner(content, topics!inner(title, subject_id, subjects!inner(name, level)))",
    )
    .eq("resolved", false)
    .order("due_at")
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((m): MistakeItem[] => {
    const topic = m.tasks?.topics;
    if (!topic) return [];
    return [
      {
        id: m.id,
        taskId: m.task_id,
        prompt: promptOf(m.tasks?.content),
        topic: topic.title,
        subjectId: topic.subject_id,
        subject: `${topic.subjects?.name ?? ""} ${topic.subjects?.level ?? ""}`.trim(),
        timesMissed: m.times_missed,
        streak: m.streak,
        step: m.step,
        dueAt: m.due_at,
        resolved: m.resolved,
      },
    ];
  });
}

export async function countResolvedMistakes(db: Db): Promise<number> {
  const { count } = await db
    .from("mistakes")
    .select("id", { count: "exact", head: true })
    .eq("resolved", true);
  return count ?? 0;
}
