// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ServerClock, formatClock, nextWarning } from "./clock";
import { draftKey, mergeDraft, parseDraft, type Draft } from "./draft";
import { compareWithPrevious, passThreshold, pctOf, summarizeExam } from "./results";

describe("ServerClock", () => {
  it("liczy czas względem serwera, mimo przesuniętego zegara klienta", () => {
    let client = 1_000_000; // zegar klienta „spóźniony” o 60 s względem serwera
    const clock = new ServerClock(1_060_000, client, () => client);
    const deadline = 1_060_000 + 10 * 60_000;
    expect(clock.remainingMs(deadline)).toBe(600_000);
    client += 5_000;
    expect(clock.remainingMs(deadline)).toBe(595_000);
  });

  it("odświeżenie strony nie cofa czasu: nowy zegar z tym samym deadline", () => {
    const deadline = 10_000_000;
    let client = 500;
    const a = new ServerClock(9_000_000, client, () => client);
    client += 100_000;
    const before = a.remainingMs(deadline);
    // „odświeżenie”: serwer podaje swój aktualny czas
    const b = new ServerClock(9_000_000 + 100_000, client, () => client);
    expect(b.remainingMs(deadline)).toBe(before);
  });

  it("nie schodzi poniżej zera i pozwala na resynchronizację", () => {
    let client = 0;
    const clock = new ServerClock(0, 0, () => client);
    client = 50_000;
    expect(clock.remainingMs(10_000)).toBe(0);
    clock.sync(1_000, client);
    expect(clock.remainingMs(10_000)).toBe(9_000);
  });
});

describe("ostrzeżenia czasowe", () => {
  it("pokazuje próg po przekroczeniu, raz", () => {
    const shown = new Set<number>();
    expect(nextWarning(31 * 60, shown)).toBeNull();
    expect(nextWarning(30 * 60, shown)).toBe(30);
    shown.add(30);
    expect(nextWarning(29 * 60, shown)).toBeNull();
    expect(nextWarning(9 * 60, shown)).toBe(10);
    shown.add(10);
    expect(nextWarning(4 * 60, shown)).toBe(5);
  });
  it("przy wejściu w trakcie pokazuje najniższy przekroczony próg", () => {
    expect(nextWarning(4 * 60, new Set())).toBe(5);
  });
});

describe("formatClock", () => {
  it.each([
    [3725, "1:02:05"],
    [59, "0:59"],
    [60, "1:00"],
    [0, "0:00"],
    [-5, "0:00"],
    [0.2, "0:01"],
  ])("%s → %s", (s, expected) => expect(formatClock(s)).toBe(expected));
});

describe("szkic lokalny", () => {
  const draft = (over: Partial<Draft> = {}): Draft => ({
    v: 1,
    savedAt: 1,
    answers: {},
    dirty: [],
    marked: [],
    markedDirty: false,
    ...over,
  });

  it("parseDraft odrzuca śmieci", () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("{")).toBeNull();
    expect(parseDraft('{"v":2}')).toBeNull();
    expect(parseDraft(JSON.stringify(draft()))).not.toBeNull();
    expect(draftKey("x")).toContain("x");
  });

  it("niepotwierdzone wpisy lokalne wygrywają z bazą", () => {
    const merged = mergeDraft(
      { answers: { a: { response: { selected: "x" }, timeSpentS: 10 } }, marked: [] },
      draft({
        answers: { a: { response: { selected: "y" }, timeSpentS: 7 } },
        dirty: ["a"],
      }),
    );
    expect(merged.answers.a).toEqual({ response: { selected: "y" }, timeSpentS: 10 });
    expect(merged.dirty).toEqual(["a"]);
  });

  it("potwierdzone wpisy lokalne nie nadpisują nowszej odpowiedzi z bazy, ale czas nie maleje", () => {
    const merged = mergeDraft(
      { answers: { a: { response: { selected: "z" }, timeSpentS: 5 } }, marked: [] },
      draft({
        answers: { a: { response: { selected: "y" }, timeSpentS: 30 } },
        dirty: [],
      }),
    );
    expect(merged.answers.a).toEqual({ response: { selected: "z" }, timeSpentS: 30 });
    expect(merged.dirty).toEqual([]);
  });

  it("odpowiedź tylko lokalna jest zachowana; flagi z szkicu tylko gdy niezapisane", () => {
    const m1 = mergeDraft(
      { answers: {}, marked: ["t1"] },
      draft({ answers: { b: { response: {}, timeSpentS: 1 } }, marked: ["t2"] }),
    );
    expect(Object.keys(m1.answers)).toEqual(["b"]);
    expect(m1.marked).toEqual(["t1"]);
    const m2 = mergeDraft(
      { answers: {}, marked: ["t1"] },
      draft({ marked: ["t2"], markedDirty: true }),
    );
    expect(m2.marked).toEqual(["t2"]);
    expect(m2.markedDirty).toBe(true);
    expect(mergeDraft({ answers: {}, marked: ["t1"] }, null).marked).toEqual(["t1"]);
  });
});

describe("wynik egzaminu", () => {
  const tasks = [
    { id: "1", topicId: "A", topicLabel: "Funkcje", maxPoints: 2 },
    { id: "2", topicId: "A", topicLabel: "Funkcje", maxPoints: 1 },
    { id: "3", topicId: "B", topicLabel: "Geometria", maxPoints: 3 },
    { id: "4", topicId: "B", topicLabel: "Geometria", maxPoints: 4 },
  ];

  it("liczy punkty, procenty, braki i oczekujące na ocenę", () => {
    const s = summarizeExam(tasks, [
      { taskId: "1", points: 2, timeSpentS: 5 },
      { taskId: "2", points: 0, timeSpentS: 5 },
      { taskId: "3", points: null, timeSpentS: 5 },
    ]);
    expect(s).toMatchObject({
      points: 2,
      maxPoints: 10,
      pct: 20,
      pending: 1,
      unanswered: 1,
    });
    expect(s.byTopic.map((t) => [t.label, t.points, t.maxPoints, t.pct])).toEqual([
      ["Geometria", 0, 7, 0],
      ["Funkcje", 2, 3, 66.67],
    ]);
  });

  it("pusty arkusz nie dzieli przez zero", () => {
    expect(summarizeExam([], []).pct).toBe(0);
    expect(pctOf(1, 0)).toBe(0);
  });

  it("próg 30% tylko na poziomie podstawowym", () => {
    expect(passThreshold("PP")).toBe(30);
    expect(passThreshold("PR")).toBeNull();
  });

  it("porównanie z poprzednimi podejściami", () => {
    expect(compareWithPrevious(50, [])).toBeNull();
    const c = compareWithPrevious(50, [
      { id: "a", submittedAt: "2026-01-01", pct: 40, seconds: 1 },
      { id: "b", submittedAt: "2026-02-01", pct: 60, seconds: 1 },
    ]);
    expect(c).toEqual({ vsLast: -10, vsBest: -10, best: 60, attempts: 2 });
  });
});
