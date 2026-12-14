import { describe, expect, it } from "vitest";
import { formatDue, NEW_MISTAKE, nextMistakeState } from "./schedule";

describe("drabina zeszytu błędów", () => {
  it("dwie poprawne z rzędu w terminie zamykają wpis (powroty po 1 i 3 dniach)", () => {
    const first = nextMistakeState(NEW_MISTAKE, true, true)!;
    expect(first.state).toEqual({ step: 1, streak: 1, resolved: false });
    expect(first.waitDays).toBe(3);
    const second = nextMistakeState(first.state, true, true)!;
    expect(second.state.resolved).toBe(true);
  });

  it("błąd w terminie przesuwa drabinę: 1 → 3 → 7 dni, potem zostaje na 7", () => {
    let state = NEW_MISTAKE;
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) {
      const next = nextMistakeState(state, false, true)!;
      waits.push(next.waitDays);
      state = next.state;
    }
    expect(waits).toEqual([3, 7, 7, 7]);
  });

  it("błąd zeruje serię poprawnych", () => {
    const ok = nextMistakeState(NEW_MISTAKE, true, true)!.state;
    expect(nextMistakeState(ok, false, true)!.state.streak).toBe(0);
  });

  it("poprawna odpowiedź przed terminem albo po zamknięciu nic nie zmienia", () => {
    expect(nextMistakeState(NEW_MISTAKE, true, false)).toBeNull();
    expect(
      nextMistakeState({ step: 1, streak: 2, resolved: true }, true, true),
    ).toBeNull();
  });

  it("nowy błąd poza terminem albo po zamknięciu zaczyna drabinę od 1 dnia", () => {
    const early = nextMistakeState(
      { step: 2, streak: 1, resolved: false },
      false,
      false,
    )!;
    expect(early).toEqual({
      state: { step: 0, streak: 0, resolved: false },
      waitDays: 1,
    });
    const reopened = nextMistakeState(
      { step: 2, streak: 2, resolved: true },
      false,
      true,
    )!;
    expect(reopened.waitDays).toBe(1);
  });

  it("formatuje termin po polsku", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(formatDue(new Date("2026-12-14T09:00:00Z"), now)).toBe("dziś");
    expect(formatDue(new Date("2026-12-15T09:00:00Z"), now)).toBe("jutro");
    expect(formatDue(new Date("2026-12-18T10:00:00Z"), now)).toBe("za 4 dni");
  });
});
