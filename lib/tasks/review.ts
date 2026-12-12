import type { ItemMark, SelfGradeScheme } from "../grading";
import type { TaskPayload } from "../schemas";

/** Dane do ekranu „klucz + wyjaśnienie” (zawierają klucz odpowiedzi — wysyłamy dopiero po odpowiedzi). */
export type ReviewData = {
  taskId: string;
  payload: TaskPayload;
  maxPoints: number;
  /** null = czeka na samoocenę */
  points: number | null;
  gradedBy: "auto" | "self" | "ai" | null;
  marks: Record<string, ItemMark>;
  explanation: string | null;
  /** Schemat samooceny; null dla zadań zamkniętych. */
  selfGrade: SelfGradeScheme | null;
};
