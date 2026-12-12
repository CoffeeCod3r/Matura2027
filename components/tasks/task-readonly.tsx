"use client";

import type { ItemMark } from "@/lib/grading";
import type { RenderableTask, TaskResponse } from "@/lib/tasks/types";
import { TaskRenderer } from "./task-renderer";

/** TaskRenderer tylko do odczytu — do użycia z komponentów serwerowych (bez funkcji w propsach). */
export function TaskReadOnly({
  task,
  value,
  marks,
}: {
  task: RenderableTask;
  value: TaskResponse;
  marks?: Record<string, ItemMark>;
}) {
  return (
    <TaskRenderer task={task} value={value} onChange={() => {}} disabled marks={marks} />
  );
}
