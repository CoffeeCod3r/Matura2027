/** Zegar egzaminu: czas liczony względem serwera (deadline_at pochodzi z bazy). */
export class ServerClock {
  private offsetMs: number;

  /**
   * @param serverNowMs czas serwera w chwili odpowiedzi
   * @param clientNowMs czas klienta w tej samej chwili (Date.now())
   */
  constructor(
    serverNowMs: number,
    clientNowMs: number,
    private readonly clientNow: () => number = () => Date.now(),
  ) {
    this.offsetMs = serverNowMs - clientNowMs;
  }

  /** Ponowna synchronizacja (np. po każdym autozapisie). */
  sync(serverNowMs: number, clientNowMs: number = this.clientNow()): void {
    this.offsetMs = serverNowMs - clientNowMs;
  }

  now(): number {
    return this.clientNow() + this.offsetMs;
  }

  /** Pozostały czas w ms (nigdy ujemny). */
  remainingMs(deadlineMs: number): number {
    return Math.max(0, deadlineMs - this.now());
  }
}

export const WARNING_MINUTES = [30, 10, 5] as const;

/**
 * Najmniejszy próg ostrzeżenia (30/10/5 min), który już przekroczono, a którego
 * jeszcze nie pokazano. Zwraca null, gdy nie ma nowego ostrzeżenia.
 */
export function nextWarning(
  remainingSeconds: number,
  shown: ReadonlySet<number>,
  thresholds: readonly number[] = WARNING_MINUTES,
): number | null {
  const crossed = thresholds.filter((m) => remainingSeconds <= m * 60 && !shown.has(m));
  return crossed.length ? Math.min(...crossed) : null;
}

/** 3725 → "1:02:05", 59 → "0:59". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
