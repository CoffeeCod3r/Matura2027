import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { sheetDuration, sheetTitle, type ConversionResult } from "./convert";
import type { TaskDraft } from "./build";

type Db = SupabaseClient<Database>;

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".zip": "application/zip",
};

export type StoreSummary = {
  tasks: number;
  skippedLocked: number;
  figures: number;
  files: number;
};

/** Zapis do bazy i Storage: pliki PDF/dane (bucket sheet-pdfs), rysunki (task-assets), exam_sheets, tasks, exam_sheet_tasks. */
export async function storeConversion(
  db: Db,
  result: ConversionResult,
  tasks: (TaskDraft & { locked?: boolean })[],
): Promise<StoreSummary> {
  const { folder, files, meta } = result;

  const { data: subject, error: subjectError } = await db
    .from("subjects")
    .select("id")
    .eq("slug", folder.subject)
    .single();
  if (subjectError || !subject)
    throw new Error(
      `Brak przedmiotu ${folder.subject} w bazie — uruchom npm run db:seed`,
    );

  const topicRows = await db
    .from("topics")
    .select("id, cke_code")
    .eq("subject_id", subject.id);
  if (topicRows.error) throw new Error(`topics: ${topicRows.error.message}`);
  const topicId = new Map((topicRows.data ?? []).map((t) => [t.cke_code, t.id]));

  // rysunki
  for (const figure of result.figures) {
    const { error } = await db.storage
      .from("task-assets")
      .upload(`${folder.subject}/sheets/${folder.slug}/${figure.fileName}`, figure.png, {
        contentType: "image/png",
        upsert: true,
      });
    if (error) throw new Error(`Storage (${figure.fileName}): ${error.message}`);
  }

  // PDF-y, nagranie, dane
  const base = `${folder.subject}/${folder.slug}`;
  const upload = async (file: string): Promise<string> => {
    const target = `${base}/${path.basename(file)}`;
    const { error } = await db.storage
      .from("sheet-pdfs")
      .upload(target, fs.readFileSync(file), {
        contentType: MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        upsert: true,
      });
    if (error) throw new Error(`Storage (${target}): ${error.message}`);
    return target;
  };
  const sheetPdf = await upload(files.arkusz);
  const rulesPdf = files.zasady ? await upload(files.zasady) : null;
  const audio = files.nagranie ? await upload(files.nagranie) : null;
  const data: string[] = [];
  for (const f of files.dane) data.push(await upload(f));

  const { data: sheet, error: sheetError } = await db
    .from("exam_sheets")
    .upsert(
      {
        subject_id: subject.id,
        slug: folder.slug,
        title: sheetTitle(folder, meta),
        year: folder.year,
        session: folder.session,
        duration_min: sheetDuration(folder, meta),
        source: "cke",
        source_ref: `content/sheets/${folder.subject}/${path.basename(folder.dir)}`,
        published: false,
        instructions: meta.instructions ?? null,
        aids: meta.aids ?? [],
        sheet_pdf: sheetPdf,
        rules_pdf: rulesPdf,
        audio_file: audio,
        data_files: data,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (sheetError || !sheet) throw new Error(`exam_sheets: ${sheetError?.message}`);

  // zadania, które zatwierdzono ręcznie w bazie, pomijamy
  const existing = await db
    .from("tasks")
    .select("external_id, locked")
    .in(
      "external_id",
      tasks.map((t) => t.id),
    );
  if (existing.error) throw new Error(`tasks: ${existing.error.message}`);
  const lockedInDb = new Set(
    (existing.data ?? []).filter((t) => t.locked).map((t) => t.external_id),
  );

  const toWrite = tasks.filter((t) => !lockedInDb.has(t.id));
  if (toWrite.length > 0) {
    const { error } = await db.from("tasks").upsert(
      toWrite.map((t) => {
        const code = t.topic.split("/")[1]!;
        const id = topicId.get(code);
        if (!id)
          throw new Error(
            `Nie znaleziono działu ${t.topic} w bazie — uruchom npm run db:import`,
          );
        return {
          external_id: t.id,
          topic_id: id,
          type: t.type,
          content: t.content as never,
          answer_key: t.answer_key as never,
          max_points: t.max_points,
          explanation: t.explanation ?? null,
          source: t.source,
          source_ref: t.source_ref,
          published: t.published,
          needs_review: t.needs_review,
          review_notes: t.review_notes,
          source_sheet_id: sheet.id,
          source_page: t.source_page,
          rules_page: t.rules_page ?? null,
          locked: t.locked ?? false,
        };
      }),
      { onConflict: "external_id" },
    );
    if (error) throw new Error(`tasks: ${error.message}`);
  }

  const rows = await db
    .from("tasks")
    .select("id, external_id")
    .in(
      "external_id",
      tasks.map((t) => t.id),
    );
  if (rows.error) throw new Error(`tasks: ${rows.error.message}`);
  const idOf = new Map((rows.data ?? []).map((r) => [r.external_id, r.id]));

  const del = await db.from("exam_sheet_tasks").delete().eq("sheet_id", sheet.id);
  if (del.error) throw new Error(`exam_sheet_tasks: ${del.error.message}`);
  const ins = await db.from("exam_sheet_tasks").insert(
    tasks.map((t, i) => ({
      sheet_id: sheet.id,
      task_id: idOf.get(t.id)!,
      position: i + 1,
      part: t.part ?? null,
    })),
  );
  if (ins.error) throw new Error(`exam_sheet_tasks: ${ins.error.message}`);

  return {
    tasks: toWrite.length,
    skippedLocked: tasks.length - toWrite.length,
    figures: result.figures.length,
    files: 1 + (rulesPdf ? 1 : 0) + (audio ? 1 : 0) + data.length,
  };
}
