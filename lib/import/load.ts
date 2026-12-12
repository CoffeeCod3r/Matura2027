import fs from "node:fs";
import path from "node:path";
import { parseCurriculum } from "./curriculum";
import { parseLesson } from "./lessons";
import { parseTaskFile } from "./tasks";
import { parseExamFile } from "./exams";
import { assertValid, crossValidate, type ContentBundle } from "./validate";
import type { ImportIssue } from "./issues";

function walk(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full, ext) : full.endsWith(ext) ? [full] : [];
    })
    .sort();
}

const rel = (base: string, file: string) =>
  path.relative(base, file).split(path.sep).join("/");

/** Czyta i waliduje całą zawartość content/ — bez dotykania bazy. Rzuca ImportValidationError. */
export function loadContent(contentDir: string): ContentBundle {
  const issues: ImportIssue[] = [];
  const bundle: ContentBundle = {
    curricula: [],
    lessons: [],
    tasks: [],
    assets: [],
    exams: [],
  };

  const readJson = (file: string, label: string): unknown => {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      issues.push({
        file: label,
        message: `niepoprawny JSON: ${(error as Error).message}`,
      });
      return undefined;
    }
  };

  const currDir = path.join(contentDir, "curriculum");
  for (const file of walk(currDir, ".json")) {
    const label = `curriculum/${rel(currDir, file)}`;
    const json = readJson(file, label);
    if (json === undefined) continue;
    const result = parseCurriculum(label, json, path.basename(file, ".json"));
    issues.push(...result.issues);
    if (result.value) bundle.curricula.push(result.value);
  }

  const lessonDir = path.join(contentDir, "lessons");
  for (const file of walk(lessonDir, ".mdx")) {
    const relPath = rel(lessonDir, file);
    const result = parseLesson(relPath, fs.readFileSync(file, "utf8"));
    issues.push(...result.issues);
    if (result.value) bundle.lessons.push(result.value);
  }

  const taskDir = path.join(contentDir, "tasks");
  for (const file of walk(taskDir, ".json")) {
    const relPath = rel(taskDir, file);
    const json = readJson(file, `tasks/${relPath}`);
    if (json === undefined) continue;
    const result = parseTaskFile(relPath, json);
    issues.push(...result.issues);
    for (const task of result.value)
      bundle.tasks.push({ file: `tasks/${relPath}`, task });
  }

  const examDir = path.join(contentDir, "exams");
  for (const file of walk(examDir, ".json")) {
    const relPath = rel(examDir, file);
    const json = readJson(file, `exams/${relPath}`);
    if (json === undefined) continue;
    const result = parseExamFile(relPath, json);
    issues.push(...result.issues);
    if (result.value) bundle.exams!.push({ ...result.value, file: `exams/${relPath}` });
  }

  const assetDir = path.join(contentDir, "assets");
  bundle.assets = walk(assetDir, "").map((file) => ({ path: rel(assetDir, file), file }));

  assertValid([...issues, ...crossValidate(bundle)]);
  return bundle;
}
