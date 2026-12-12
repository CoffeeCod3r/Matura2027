import fs from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { parseTopicRef } from "./schemas";
import type { ContentBundle } from "./validate";

export type ImportSummary = {
  topics: number;
  lessons: number;
  tasks: number;
  assets: number;
  exams: number;
};

const CONTENT_TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
};

type Db = SupabaseClient<Database>;

/**
 * Idempotentny upsert: subjects muszą już istnieć (npm run db:seed).
 * Klucze: topics (subject_id, cke_code), lessons.slug, tasks.external_id.
 * Niczego nie usuwa — usunięte z content/ rekordy zostają w bazie.
 */
export async function writeBundle(db: Db, bundle: ContentBundle): Promise<ImportSummary> {
  const { data: subjects, error: subjectsError } = await db
    .from("subjects")
    .select("id, slug");
  if (subjectsError) throw new Error(`subjects: ${subjectsError.message}`);
  const subjectId = new Map((subjects ?? []).map((s) => [s.slug, s.id]));

  const topicId = new Map<string, string>(); // "<przedmiot>/<kod>" -> uuid
  let topicCount = 0;

  for (const { file, rows } of bundle.curricula) {
    const sid = subjectId.get(file.subject);
    if (!sid)
      throw new Error(
        `Brak przedmiotu "${file.subject}" w bazie — uruchom najpierw npm run db:seed`,
      );

    const maxDepth = Math.max(...rows.map((r) => r.depth));
    for (let depth = 0; depth <= maxDepth; depth++) {
      const level = rows
        .filter((r) => r.depth === depth)
        .map((r) => ({
          subject_id: sid,
          parent_id: r.parent_code
            ? (topicId.get(`${file.subject}/${r.parent_code}`) ?? null)
            : null,
          cke_code: r.cke_code,
          title: r.title,
          description: r.description,
          position: r.position,
          needs_verification: r.needs_verification,
        }));
      if (level.length === 0) continue;
      const { data, error } = await db
        .from("topics")
        .upsert(level, { onConflict: "subject_id,cke_code" })
        .select("id, cke_code");
      if (error) throw new Error(`topics (${file.subject}): ${error.message}`);
      for (const row of data ?? [])
        topicId.set(`${file.subject}/${row.cke_code}`, row.id);
      topicCount += level.length;
    }
  }

  const resolveTopic = (ref: string): string => {
    const id = topicId.get(ref);
    if (!id) throw new Error(`Nie znaleziono działu ${ref} w bazie`);
    return id;
  };

  if (bundle.lessons.length > 0) {
    const { error } = await db.from("lessons").upsert(
      bundle.lessons.map((l) => ({
        topic_id: resolveTopic(l.topicRef),
        slug: l.slug,
        title: l.title,
        content_path: l.content_path,
        est_minutes: l.est_minutes,
        position: l.position,
        published: l.published,
      })),
      { onConflict: "slug" },
    );
    if (error) throw new Error(`lessons: ${error.message}`);
  }

  if (bundle.tasks.length > 0) {
    const { error } = await db.from("tasks").upsert(
      bundle.tasks.map(({ task: t }) => {
        parseTopicRef(t.topicRef);
        return {
          external_id: t.external_id,
          topic_id: resolveTopic(t.topicRef),
          type: t.type,
          content: t.content as never,
          answer_key: t.answer_key as never,
          max_points: t.max_points,
          difficulty: t.difficulty,
          explanation: t.explanation,
          source: t.source,
          source_ref: t.source_ref,
          published: t.published,
        };
      }),
      { onConflict: "external_id" },
    );
    if (error) throw new Error(`tasks: ${error.message}`);
  }

  // arkusze: upsert po slug; przypisanie zadań wymieniane w całości (unique sheet_id+position)
  for (const exam of bundle.exams ?? []) {
    const sid = subjectId.get(exam.subject);
    if (!sid)
      throw new Error(
        `Brak przedmiotu "${exam.subject}" w bazie — uruchom najpierw npm run db:seed`,
      );
    const { data: sheet, error } = await db
      .from("exam_sheets")
      .upsert(
        {
          slug: exam.slug,
          subject_id: sid,
          title: exam.title,
          year: exam.year,
          session: exam.session,
          duration_min: exam.duration_min,
          source: exam.source,
          source_ref: exam.source_ref,
          published: exam.published,
          instructions: exam.instructions,
          aids: exam.aids,
          formula_sheet: exam.formula_sheet,
        },
        { onConflict: "slug" },
      )
      .select("id")
      .single();
    if (error || !sheet) throw new Error(`exam_sheets (${exam.slug}): ${error?.message}`);

    const { data: taskRows, error: taskError } = await db
      .from("tasks")
      .select("id, external_id")
      .in(
        "external_id",
        exam.tasks.map((t) => t.externalId),
      );
    if (taskError) throw new Error(`exam tasks (${exam.slug}): ${taskError.message}`);
    const taskId = new Map((taskRows ?? []).map((t) => [t.external_id, t.id]));

    const del = await db.from("exam_sheet_tasks").delete().eq("sheet_id", sheet.id);
    if (del.error)
      throw new Error(`exam_sheet_tasks (${exam.slug}): ${del.error.message}`);
    const ins = await db.from("exam_sheet_tasks").insert(
      exam.tasks.map((t, i) => {
        const id = taskId.get(t.externalId);
        if (!id)
          throw new Error(`Brak zadania ${t.externalId} w bazie (arkusz ${exam.slug})`);
        return { sheet_id: sheet.id, task_id: id, position: i + 1, part: t.part };
      }),
    );
    if (ins.error)
      throw new Error(`exam_sheet_tasks (${exam.slug}): ${ins.error.message}`);
  }

  // obrazki do zadań → publiczny bucket Storage (upsert; ścieżka = ścieżka względem content/assets)
  for (const asset of bundle.assets ?? []) {
    const ext = asset.path.split(".").pop()?.toLowerCase() ?? "";
    const contentType = CONTENT_TYPES[ext];
    if (!contentType)
      throw new Error(`assets/${asset.path}: nieobsługiwane rozszerzenie .${ext}`);
    const { error } = await db.storage
      .from("task-assets")
      .upload(asset.path, fs.readFileSync(asset.file), { contentType, upsert: true });
    if (error) throw new Error(`assets/${asset.path}: ${error.message}`);
  }

  return {
    assets: bundle.assets?.length ?? 0,
    exams: bundle.exams?.length ?? 0,
    topics: topicCount,
    lessons: bundle.lessons.length,
    tasks: bundle.tasks.length,
  };
}
