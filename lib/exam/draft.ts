import { z } from "zod";

/** Szkic egzaminu trzymany w localStorage jako zapas, gdy zapis do bazy się nie powiedzie. */
export const DraftSchema = z.object({
  v: z.literal(1),
  savedAt: z.number(),
  /** taskId → odpowiedź i skumulowany czas */
  answers: z.record(
    z.string(),
    z.object({ response: z.unknown(), timeSpentS: z.number().int().min(0) }),
  ),
  /** taskId, których baza jeszcze nie potwierdziła */
  dirty: z.array(z.string()),
  marked: z.array(z.string()),
  markedDirty: z.boolean(),
});
export type Draft = z.infer<typeof DraftSchema>;

export const draftKey = (attemptId: string) => `maturator:exam:${attemptId}`;

export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const parsed = DraftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type AnswerState = { response: unknown; timeSpentS: number };

export type MergedState = {
  answers: Record<string, AnswerState>;
  marked: string[];
  /** zadania, które trzeba jeszcze wysłać do bazy */
  dirty: string[];
  markedDirty: boolean;
};

/**
 * Łączy stan z bazy ze szkicem lokalnym: niepotwierdzone (dirty) wpisy lokalne wygrywają,
 * czasy to max(baza, lokalny) — czas nigdy się nie cofa.
 */
export function mergeDraft(
  server: { answers: Record<string, AnswerState>; marked: string[] },
  draft: Draft | null,
): MergedState {
  const answers: Record<string, AnswerState> = { ...server.answers };
  const dirty: string[] = [];
  if (draft) {
    for (const [id, local] of Object.entries(draft.answers)) {
      const remote = answers[id];
      const wins = draft.dirty.includes(id) || !remote;
      answers[id] = {
        response: wins ? local.response : remote!.response,
        timeSpentS: Math.max(local.timeSpentS, remote?.timeSpentS ?? 0),
      };
      if (draft.dirty.includes(id)) dirty.push(id);
    }
  }
  const useLocalMarks = draft?.markedDirty === true;
  return {
    answers,
    marked: useLocalMarks ? draft.marked : server.marked,
    dirty,
    markedDirty: useLocalMarks,
  };
}
