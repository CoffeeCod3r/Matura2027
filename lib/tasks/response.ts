import { countWords } from "../text/words";
import type { TaskType } from "../schemas";
import type { RenderableTask, ResponseOf, TaskResponse } from "./types";

/** Pusty szkic odpowiedzi dla danego typu zadania. */
export function emptyResponse(task: RenderableTask): TaskResponse {
  switch (task.type) {
    case "closed_single":
      return { selected: "" };
    case "closed_multi":
      return { selected: [] };
    case "true_false":
      return { verdicts: [] };
    case "matching":
      return { pairs: [] };
    case "open_short":
    case "open_long":
    case "essay":
      return { text: "" };
    case "code":
      return { code: task.content.starterCode ?? "", language: task.content.language };
    case "sql":
      return { query: "" };
  }
}

/** Czy odpowiedź jest na tyle wypełniona, by ją wysłać (przycisk „Sprawdź/Dalej”). */
export function isAnswered(task: RenderableTask, response: TaskResponse): boolean {
  switch (task.type) {
    case "closed_single":
      return (response as ResponseOf<"closed_single">).selected !== "";
    case "closed_multi":
      return (response as ResponseOf<"closed_multi">).selected.length > 0;
    case "true_false":
      return (response as ResponseOf<"true_false">).verdicts.length > 0;
    case "matching":
      return (response as ResponseOf<"matching">).pairs.length > 0;
    case "open_short":
    case "open_long":
      return (response as ResponseOf<"open_short">).text.trim().length > 0;
    case "essay":
      return countWords((response as ResponseOf<"essay">).text) > 0;
    case "code":
      return (response as ResponseOf<"code">).code.trim().length > 0;
    case "sql":
      return (response as ResponseOf<"sql">).query.trim().length > 0;
  }
}

export type { TaskType };
