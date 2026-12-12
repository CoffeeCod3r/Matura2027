import matter from "gray-matter";
import { LessonFrontmatterSchema, parseTopicRef } from "./schemas";
import { zodIssues, type ImportIssue } from "./issues";
import { SubjectSchema } from "../subjects";

export type ParsedLesson = {
  subject: string;
  slug: string;
  /** Ścieżka względem content/lessons, zawsze z '/'. */
  content_path: string;
  topicRef: string;
  title: string;
  est_minutes: number | null;
  position: number;
  published: boolean;
  body: string;
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** relPath: "<przedmiot>/<slug>.mdx" względem content/lessons. */
export function parseLesson(
  relPath: string,
  raw: string,
): { value?: ParsedLesson; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const parts = relPath.split("/");
  const fileName = parts.at(-1) ?? relPath;
  const slug = fileName.replace(/\.mdx$/, "");
  const folder = parts.length === 2 ? parts[0] : undefined;

  if (!folder || !SubjectSchema.safeParse(folder).success) {
    issues.push({
      file: relPath,
      message: "lekcja musi leżeć w content/lessons/<przedmiot>/<slug>.mdx",
    });
  }
  if (!SLUG_RE.test(slug)) {
    issues.push({
      file: relPath,
      message: `nieprawidłowy slug "${slug}" (małe litery, cyfry, '-')`,
    });
  }

  let data: unknown;
  let body: string;
  try {
    const parsed = matter(raw);
    data = parsed.data;
    body = parsed.content;
  } catch (error) {
    return {
      issues: [
        ...issues,
        { file: relPath, message: `błąd frontmatter: ${(error as Error).message}` },
      ],
    };
  }

  const fm = LessonFrontmatterSchema.safeParse(data);
  if (!fm.success)
    return { issues: [...issues, ...zodIssues(relPath, fm.error, "frontmatter ")] };

  if (body.trim().length === 0)
    issues.push({ file: relPath, message: "pusta treść lekcji" });

  const topic = parseTopicRef(fm.data.topic);
  if (folder && topic.subject !== folder) {
    issues.push({
      file: relPath,
      message: `topic wskazuje przedmiot "${topic.subject}", a plik leży w "${folder}"`,
    });
  }
  if (issues.length) return { issues };

  return {
    issues,
    value: {
      subject: topic.subject,
      slug,
      content_path: relPath,
      topicRef: fm.data.topic,
      title: fm.data.title,
      est_minutes: fm.data.est_minutes ?? null,
      position: fm.data.position ?? 0,
      published: fm.data.published ?? true,
      body,
    },
  };
}
