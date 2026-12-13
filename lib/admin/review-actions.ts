"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/guard";
import { TaskTypeSchema, parseTaskPayload } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

export type ReviewState = { ok: false; message: string; fields?: string[] } | null;

const JsonText = z.string().transform((text, ctx) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    ctx.addIssue({ code: "custom", message: "niepoprawny JSON" });
    return z.NEVER;
  }
});

const FormSchema = z.object({
  taskId: z.uuid(),
  type: TaskTypeSchema,
  content: JsonText,
  answer_key: JsonText,
  max_points: z.coerce.number().positive().max(50),
  topic_id: z.uuid(),
  explanation: z.string().trim().optional(),
  published: z.boolean(),
  keep: z.boolean(),
});

/** Zapis poprawek zadania z /admin/review: walidacja Zod, zdjęcie flagi needs_review, zablokowanie przed nadpisaniem przez konwerter. */
export async function saveReview(
  _prev: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  await requireAdmin();

  const parsed = FormSchema.safeParse({
    taskId: formData.get("taskId"),
    type: formData.get("type"),
    content: formData.get("content"),
    answer_key: formData.get("answer_key"),
    max_points: formData.get("max_points"),
    topic_id: formData.get("topic_id"),
    explanation: formData.get("explanation") ?? "",
    published: formData.get("published") === "on",
    keep: formData.get("intent") === "keep",
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    };
  }
  const f = parsed.data;

  let payload;
  try {
    payload = parseTaskPayload({
      type: f.type,
      content: f.content,
      answer_key: f.answer_key,
    });
  } catch (error) {
    const issues = (
      error as { issues?: { path: (string | number)[]; message: string }[] }
    ).issues;
    return {
      ok: false,
      message: issues
        ? issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
        : "Treść lub klucz nie spełnia schematu zadania.",
    };
  }

  const db = createAdminClient();
  const { data: current, error: readError } = await db
    .from("tasks")
    .select("id, source_sheet_id")
    .eq("id", f.taskId)
    .single();
  if (readError || !current) return { ok: false, message: "Nie znaleziono zadania." };

  const { error } = await db
    .from("tasks")
    .update({
      type: f.type,
      content: payload.content as never,
      answer_key: payload.answerKey as never,
      max_points: f.max_points,
      topic_id: f.topic_id,
      explanation: f.explanation ? f.explanation : null,
      published: f.published,
      needs_review: f.keep,
      review_notes: f.keep ? undefined : [],
      locked: true,
    })
    .eq("id", f.taskId);
  if (error) return { ok: false, message: `Zapis nie powiódł się: ${error.message}` };

  // następne zadanie do przeglądu z tego samego arkusza
  let next = db
    .from("tasks")
    .select("id")
    .eq("needs_review", true)
    .neq("id", f.taskId)
    .order("external_id")
    .limit(1);
  if (current.source_sheet_id) next = next.eq("source_sheet_id", current.source_sheet_id);
  const { data: nextTask } = await next.maybeSingle();
  redirect(nextTask ? `/admin/review/${nextTask.id}` : "/admin/review?gotowe=1");
}
