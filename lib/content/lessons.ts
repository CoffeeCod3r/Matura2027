import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";

const LESSONS_DIR = path.resolve(process.cwd(), "content", "lessons");

/** Czyta treść MDX lekcji (bez frontmatter). Chroni przed wyjściem poza content/lessons. */
export async function readLessonBody(contentPath: string): Promise<string> {
  const full = path.resolve(LESSONS_DIR, contentPath);
  if (!full.startsWith(LESSONS_DIR + path.sep) || !full.endsWith(".mdx")) {
    throw new Error("Nieprawidłowa ścieżka lekcji");
  }
  return matter(await fs.readFile(full, "utf8")).content;
}
