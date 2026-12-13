import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { EXAM_SCHEDULE } from "../config/exam-schedule";
import { SubjectSchema, SUBJECTS, type Subject } from "../subjects";
import { buildTask, type BuildContext, type TaskDraft } from "./build";
import { openPdf, readPdf, renderCrop } from "./pdf";
import { parseRules } from "./rules";
import { segmentTasks, taskLabel } from "./segment";
import { readPfTable } from "./tables";
import { leafCandidates, slugify, type TopicCandidate } from "./topic";
import type { PageImage, RawTask, RulesEntry } from "./types";

export type SheetFolder = {
  dir: string;
  subject: Subject;
  year: number;
  session: string;
  slug: string;
};

/** Rozpoznaje content/sheets/<przedmiot>/<rok>-<sesja>. */
export function parseSheetFolder(dir: string): SheetFolder {
  const abs = path.resolve(dir);
  const name = path.basename(abs);
  const subject = SubjectSchema.safeParse(path.basename(path.dirname(abs)));
  const m = /^(\d{4})-(.+)$/.exec(name);
  if (!subject.success || !m) {
    throw new Error(
      `Folder "${dir}" nie pasuje do content/sheets/<przedmiot>/<rok>-<sesja> ` +
        `(przedmioty: ${SubjectSchema.options.join(", ")}).`,
    );
  }
  const session = m[2]!;
  return {
    dir: abs,
    subject: subject.data,
    year: Number(m[1]),
    session,
    slug: `${subject.data}-${m[1]}-${slugify(session)}`,
  };
}

export const SheetMetaSchema = z.object({
  title: z.string().optional(),
  duration_min: z.number().int().positive().optional(),
  aids: z.array(z.string()).optional(),
  instructions: z.string().optional(),
});

export type SheetFiles = {
  arkusz: string;
  zasady: string | null;
  nagranie: string | null;
  dane: string[];
};

const DATA_EXT = new Set([
  ".txt",
  ".csv",
  ".zip",
  ".sql",
  ".db",
  ".json",
  ".xlsx",
  ".xls",
  ".accdb",
  ".py",
  ".cpp",
]);

export function findSheetFiles(dir: string): SheetFiles {
  const arkusz = path.join(dir, "arkusz.pdf");
  if (!fs.existsSync(arkusz)) throw new Error(`Brak pliku ${arkusz}`);
  const zasady = path.join(dir, "zasady.pdf");
  const nagranie = path.join(dir, "nagranie.mp3");
  const dane = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        DATA_EXT.has(path.extname(f).toLowerCase()) &&
        f !== "tasks.json" &&
        f !== "sheet.json",
    )
    .sort()
    .map((f) => path.join(dir, f));
  return {
    arkusz,
    zasady: fs.existsSync(zasady) ? zasady : null,
    nagranie: fs.existsSync(nagranie) ? nagranie : null,
    dane,
  };
}

export type ExtractedFigure = {
  taskLabel: string;
  page: number;
  index: number;
  fileName: string;
  png: Uint8Array;
};

export type ConversionResult = {
  folder: SheetFolder;
  files: SheetFiles;
  meta: z.infer<typeof SheetMetaSchema>;
  tasks: TaskDraft[];
  figures: ExtractedFigure[];
  warnings: string[];
  stats: { pages: number; rulesPages: number | null; rulesFound: number };
};

/** Przypisuje rysunki do zadań wg kolejności czytania (strona rosnąco, y malejąco). */
export function assignImages(
  tasks: readonly RawTask[],
  images: readonly PageImage[],
): Map<string, PageImage[]> {
  const result = new Map<string, PageImage[]>();
  for (const image of images) {
    const top = image.rect.y + image.rect.h;
    let owner: RawTask | null = null;
    for (const task of tasks) {
      const before =
        task.startPage < image.page ||
        (task.startPage === image.page && task.startY >= top - 1);
      if (before) owner = task;
    }
    // rysunki za końcem treści zadania (np. tabele egzaminatora na ostatnich stronach) pomijamy
    if (!owner || image.page > owner.endPage) continue;
    result.set(taskLabel(owner), [...(result.get(taskLabel(owner)) ?? []), image]);
  }
  return result;
}

export type ConvertOptions = {
  /** katalog z drzewami działów (content/curriculum) */
  curriculumDir: string;
  /** czy renderować rysunki (wolne) */
  renderFigures?: boolean;
};

function loadTopics(subject: Subject, dir: string): TopicCandidate[] {
  const file = path.join(dir, `${subject}.json`);
  if (!fs.existsSync(file)) return [];
  const json = JSON.parse(fs.readFileSync(file, "utf8")) as {
    nodes?: Parameters<typeof leafCandidates>[0];
  };
  return leafCandidates(json.nodes ?? []);
}

export async function convertFolder(
  dir: string,
  options: ConvertOptions,
): Promise<ConversionResult> {
  const folder = parseSheetFolder(dir);
  const files = findSheetFiles(folder.dir);
  const warnings: string[] = [];

  const metaFile = path.join(folder.dir, "sheet.json");
  const meta = fs.existsSync(metaFile)
    ? SheetMetaSchema.parse(JSON.parse(fs.readFileSync(metaFile, "utf8")))
    : {};

  const sheetBytes = new Uint8Array(fs.readFileSync(files.arkusz));
  const sheet = await readPdf(sheetBytes);
  if (sheet.lines.length === 0) {
    warnings.push(
      "arkusz.pdf nie zawiera warstwy tekstowej (skan?) — potrzebny OCR, nic nie wyodrębniono",
    );
  }
  const segmentation = segmentTasks(sheet.lines);
  warnings.push(...segmentation.warnings.map((w) => `arkusz: ${w}`));

  let rules = new Map<string, RulesEntry>();
  let rulesPages: number | null = null;
  if (files.zasady) {
    const parsed = await readPdf(new Uint8Array(fs.readFileSync(files.zasady)));
    rulesPages = parsed.pages;
    rules = parseRules(parsed.lines);
    if (rules.size === 0) warnings.push("zasady.pdf: nie rozpoznano żadnego zadania");
  } else {
    warnings.push("brak zasady.pdf — klucze odpowiedzi i schematy do uzupełnienia");
  }

  const topics = loadTopics(folder.subject, options.curriculumDir);
  const fallbackTopic = topics[0];
  if (!fallbackTopic)
    throw new Error(
      `Brak drzewa działów dla ${folder.subject} (content/curriculum/${folder.subject}.json)`,
    );

  const ctx: BuildContext = {
    subject: folder.subject,
    sheetKey: folder.slug,
    folderRef: `${path.basename(path.dirname(folder.dir))}/${path.basename(folder.dir)}`,
    topics,
    fallbackTopic,
  };

  const owned = assignImages(segmentation.tasks, sheet.images);
  const figures: ExtractedFigure[] = [];
  const opened = options.renderFigures === false ? null : await openPdf(sheetBytes);

  const tasks: TaskDraft[] = [];
  for (const [taskIndex, raw] of segmentation.tasks.entries()) {
    const images = owned.get(taskLabel(raw)) ?? [];
    const assets: { url: string; alt: string }[] = [];
    let index = 0;
    for (const image of images) {
      index += 1;
      const fileName = `z${String(raw.number).padStart(2, "0")}${raw.sub === null ? "" : `-${raw.sub}`}-${index}.png`;
      const url = `${folder.subject}/sheets/${folder.slug}/${fileName}`;
      assets.push({
        url,
        alt: `Rysunek do zadania ${taskLabel(raw)} (arkusz, str. ${image.page}) — uzupełnij opis`,
      });
      if (opened)
        figures.push({
          taskLabel: taskLabel(raw),
          page: image.page,
          index,
          fileName,
          png: await renderCrop(opened, image.page, image.rect),
        });
    }
    const task = buildTask(raw, rules.get(taskLabel(raw)), ctx, assets);
    if (assets.length) {
      task.review_notes.push("rysunki wycięte automatycznie — sprawdź opis (alt) i kadr");
      task.needs_review = true;
      task.published = false;
    }
    if (
      task.type !== "true_false" &&
      /Zaznacz P, jeśli/.test(String(task.content.prompt))
    ) {
      // tabela P/F bez numerów wierszy — klasyfikator jej nie rozpoznał; odczytujemy z pozycji
      const next = segmentation.tasks[taskIndex + 1];
      const yBottom = next && next.startPage === raw.startPage ? next.startY : 0;
      const rows = readPfTable(sheet.items, raw.startPage, raw.startY, yBottom);
      const answer = rules.get(taskLabel(raw))?.answer;
      if (rows && rows.length >= 2) {
        const verdicts =
          answer && /^[PF]+$/.test(answer) && answer.length === rows.length
            ? [...answer]
            : null;
        task.type = "true_false";
        task.content = {
          prompt: task.content.prompt,
          ...(task.content.material ? { material: task.content.material } : {}),
          statements: rows,
        };
        task.answer_key = {
          verdicts: rows.map((r, i) => ({
            id: r.id,
            value: verdicts ? verdicts[i] === "P" : true,
          })),
        };
        task.review_notes = task.review_notes.filter(
          (n) => !/schemat punktowania|zadanie otwarte/.test(n),
        );
        task.review_notes.push("zadanie P/F rozpoznane z układu tabeli — porównaj z PDF");
        if (!verdicts)
          task.review_notes.push(
            "nie rozpoznano ocen P/F — ustawiono wszystkie jako prawdziwe",
          );
      }
    }
    if (task.type === "true_false") {
      // tabela „stwierdzenie | P | F”: układ komórek odczytujemy z pozycji, nie z linii tekstu
      const next = segmentation.tasks[taskIndex + 1];
      const yBottom = next && next.startPage === raw.startPage ? next.startY : 0;
      const rows = readPfTable(sheet.items, raw.startPage, raw.startY, yBottom);
      const current = task.content.statements as { id: string; text: string }[];
      if (
        rows &&
        rows.length === current.length &&
        rows.every((r) => r.text.length > 8)
      ) {
        task.content.statements = rows;
        task.review_notes = task.review_notes.filter(
          (n) => !n.startsWith("stwierdzenia P/F"),
        );
        task.review_notes.push(
          "stwierdzenia P/F odczytane z układu tabeli — porównaj z PDF",
        );
      }
    }
    tasks.push(task);
  }

  for (const n of rules.keys()) {
    if (!segmentation.tasks.some((t) => taskLabel(t) === n))
      warnings.push(`zasady: zadanie ${n} nie występuje w arkuszu`);
  }

  return {
    folder,
    files,
    meta,
    tasks,
    figures,
    warnings,
    stats: { pages: sheet.pages, rulesPages, rulesFound: rules.size },
  };
}

/** Plik tasks.json zachowuje ręczne zatwierdzenia: zadania z `locked: true` nie są nadpisywane. */
export function mergeWithExisting(
  fresh: TaskDraft[],
  existingFile: string,
): { tasks: (TaskDraft & { locked?: boolean })[]; kept: number } {
  if (!fs.existsSync(existingFile)) return { tasks: fresh, kept: 0 };
  const old = JSON.parse(fs.readFileSync(existingFile, "utf8")) as (TaskDraft & {
    locked?: boolean;
  })[];
  const locked = new Map(old.filter((t) => t.locked).map((t) => [t.id, t]));
  let kept = 0;
  const tasks = fresh.map((t) => {
    const previous = locked.get(t.id);
    if (previous) {
      kept += 1;
      return previous;
    }
    return t;
  });
  return { tasks, kept };
}

export function sheetTitle(
  folder: SheetFolder,
  meta: z.infer<typeof SheetMetaSchema>,
): string {
  return (
    meta.title ??
    `${SUBJECTS[folder.subject].name} — arkusz CKE ${folder.year} (${folder.session})`
  );
}

export function sheetDuration(
  folder: SheetFolder,
  meta: z.infer<typeof SheetMetaSchema>,
): number {
  return meta.duration_min ?? EXAM_SCHEDULE[folder.subject].durationMin;
}
