import { z } from "zod";

export const SubjectSchema = z.enum([
  "polski-pp",
  "matematyka-pp",
  "angielski-pp",
  "angielski-pr",
  "matematyka-pr",
  "fizyka-pr",
  "informatyka-pr",
]);

export type Subject = z.infer<typeof SubjectSchema>;

export const LevelSchema = z.enum(["PP", "PR"]);
export type Level = z.infer<typeof LevelSchema>;

export const SUBJECTS: Record<Subject, { name: string; level: Level }> = {
  "polski-pp": { name: "Język polski", level: "PP" },
  "matematyka-pp": { name: "Matematyka", level: "PP" },
  "angielski-pp": { name: "Język angielski", level: "PP" },
  "angielski-pr": { name: "Język angielski", level: "PR" },
  "matematyka-pr": { name: "Matematyka", level: "PR" },
  "fizyka-pr": { name: "Fizyka", level: "PR" },
  "informatyka-pr": { name: "Informatyka", level: "PR" },
};
