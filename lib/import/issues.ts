import type { z } from "zod";

export type ImportIssue = { file: string; message: string };

export class ImportValidationError extends Error {
  constructor(public readonly issues: readonly ImportIssue[]) {
    super(
      `Walidacja importu nie powiodła się (${issues.length}):\n` +
        issues.map((i) => ` - ${i.file}: ${i.message}`).join("\n"),
    );
    this.name = "ImportValidationError";
  }
}

export function zodIssues(file: string, error: z.ZodError, prefix = ""): ImportIssue[] {
  return error.issues.map((issue) => ({
    file,
    message: `${prefix}${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`,
  }));
}
