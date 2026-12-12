/** Stoper z pauzą (np. gdy karta jest w tle) — do mierzenia czasu spędzonego nad zadaniem. */
export class Stopwatch {
  private accumulatedMs = 0;
  private startedAt: number | null = null;

  constructor(private readonly now: () => number = () => Date.now()) {}

  start(): void {
    this.accumulatedMs = 0;
    this.startedAt = this.now();
  }

  pause(): void {
    if (this.startedAt === null) return;
    this.accumulatedMs += this.now() - this.startedAt;
    this.startedAt = null;
  }

  resume(): void {
    if (this.startedAt === null) this.startedAt = this.now();
  }

  /** Pełne sekundy (zaokrąglone do najbliższej), nie mniej niż 0. */
  elapsedSeconds(): number {
    const running = this.startedAt === null ? 0 : this.now() - this.startedAt;
    return Math.max(0, Math.round((this.accumulatedMs + running) / 1000));
  }
}
