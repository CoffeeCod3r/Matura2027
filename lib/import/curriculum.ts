import {
  CurriculumFileSchema,
  type CurriculumFile,
  type CurriculumNode,
} from "./schemas";
import { zodIssues, type ImportIssue } from "./issues";

export type TopicRow = {
  subject: string;
  cke_code: string;
  parent_code: string | null;
  title: string;
  description: string | null;
  position: number;
  needs_verification: boolean;
  depth: number;
};

/** Spłaszcza drzewo do wierszy w kolejności przechodzenia wszerz-po-głębokości (rodzic przed dzieckiem). */
export function flattenCurriculum(file: CurriculumFile): TopicRow[] {
  const rows: TopicRow[] = [];
  const walk = (
    nodes: readonly CurriculumNode[],
    parent: string | null,
    depth: number,
  ) => {
    nodes.forEach((node, index) => {
      rows.push({
        subject: file.subject,
        cke_code: node.cke_code,
        parent_code: parent,
        title: node.title,
        description: node.description ?? null,
        position: index,
        needs_verification: node.verify ?? false,
        depth,
      });
      walk(node.children ?? [], node.cke_code, depth + 1);
    });
  };
  walk(file.nodes, null, 0);
  return rows;
}

export type ParsedCurriculum = { file: CurriculumFile; rows: TopicRow[] };

/** Waliduje plik curriculum (Zod + unikalność kodów + zgodność z nazwą pliku). */
export function parseCurriculum(
  fileName: string,
  json: unknown,
  expectedSubject?: string,
): { value?: ParsedCurriculum; issues: ImportIssue[] } {
  const parsed = CurriculumFileSchema.safeParse(json);
  if (!parsed.success) return { issues: zodIssues(fileName, parsed.error) };

  const issues: ImportIssue[] = [];
  if (expectedSubject && parsed.data.subject !== expectedSubject) {
    issues.push({
      file: fileName,
      message: `pole "subject" (${parsed.data.subject}) nie zgadza się z nazwą pliku (${expectedSubject})`,
    });
  }

  const rows = flattenCurriculum(parsed.data);
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.cke_code)) {
      issues.push({ file: fileName, message: `powtórzony cke_code "${row.cke_code}"` });
    }
    seen.add(row.cke_code);
  }

  return issues.length ? { issues } : { value: { file: parsed.data, rows }, issues };
}
