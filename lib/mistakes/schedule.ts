/** Drabina powrotów zeszytu błędów (dni): po błędzie wraca po 1, potem 3, potem 7 dniach. */
export const MISTAKE_LADDER_DAYS = [1, 3, 7] as const;
/** Ile poprawnych odpowiedzi z rzędu zamyka wpis. */
export const MISTAKE_CLEAR_STREAK = 2;

export type MistakeState = { step: number; streak: number; resolved: boolean };

/**
 * Lustro logiki SQL (`record_mistake` / `resolve_mistake`) — do testów i podpisów w interfejsie.
 * `due` = czy odpowiedź padła w terminie powrotu.
 */
export function nextMistakeState(
  state: MistakeState,
  correct: boolean,
  due: boolean,
): { state: MistakeState; waitDays: number } | null {
  if (correct) {
    if (state.resolved || !due) return null; // wcześniejsza poprawna nie zmienia harmonogramu
    const streak = state.streak + 1;
    const step = Math.min(state.step + 1, 2);
    return {
      state: { step, streak, resolved: streak >= MISTAKE_CLEAR_STREAK },
      waitDays: MISTAKE_LADDER_DAYS[step]!,
    };
  }
  const advance = !state.resolved && due;
  const step = advance ? Math.min(state.step + 1, 2) : 0;
  return {
    state: { step, streak: 0, resolved: false },
    waitDays: MISTAKE_LADDER_DAYS[advance ? step : 0]!,
  };
}

/** Pierwszy błąd: wpis wraca za 1 dzień. */
export const NEW_MISTAKE: MistakeState = { step: 0, streak: 0, resolved: false };

export function formatDue(due: Date, now: Date): string {
  const diff = due.getTime() - now.getTime();
  if (diff <= 0) return "dziś";
  const days = Math.ceil(diff / 86_400_000);
  return days === 1 ? "jutro" : `za ${days} dni`;
}
