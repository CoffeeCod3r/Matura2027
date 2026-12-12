import type { z } from "zod";
import { TASK_SCHEMAS, type TaskPayload, type TaskType } from "../schemas";

export type ContentOf<T extends TaskType> = z.infer<(typeof TASK_SCHEMAS)[T]["content"]>;
export type ResponseOf<T extends TaskType> = z.infer<
  (typeof TASK_SCHEMAS)[T]["response"]
>;

/** Zadanie w postaci bezpiecznej dla klienta: BEZ klucza odpowiedzi. */
export type RenderableTask = {
  [T in TaskType]: { id: string; type: T; content: ContentOf<T>; maxPoints: number };
}[TaskType];

export type TaskResponse = { [T in TaskType]: ResponseOf<T> }[TaskType];

export function toRenderable(
  id: string,
  payload: TaskPayload,
  maxPoints: number,
): RenderableTask {
  // `type` i `content` pochodzą z tego samego wariantu unii, więc są ze sobą spójne.
  return {
    id,
    type: payload.type,
    content: payload.content,
    maxPoints,
  } as RenderableTask;
}
