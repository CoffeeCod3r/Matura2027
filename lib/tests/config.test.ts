// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  matchesDifficulty,
  parseAttemptConfig,
  pickWeakTopics,
  selectTasks,
  TestConfigSchema,
} from "./config";
import { Stopwatch } from "./stopwatch";

const task = (id: string, difficulty: number | null) => ({ id, difficulty });
const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe("matchesDifficulty", () => {
  it.each([
    [1, "easy", true],
    [2, "easy", true],
    [3, "easy", false],
    [3, "medium", true],
    [4, "hard", true],
    [5, "hard", true],
    [2, "hard", false],
    [null, "any", true],
    [null, "easy", false],
    [5, "any", true],
  ] as const)("trudność %s / filtr %s → %s", (d, filter, expected) => {
    expect(matchesDifficulty(d, filter)).toBe(expected);
  });
});

describe("selectTasks", () => {
  const all = [task("a", 1), task("b", 2), task("c", 3), task("d", 4), task("e", null)];

  it("filtruje po trudności i ogranicza do count", () => {
    const out = selectTasks(all, { count: 5, difficulty: "easy" });
    expect(out.map((t) => t.id).sort()).toEqual(["a", "b"]);
    expect(selectTasks(all, { count: 1, difficulty: "any" })).toHaveLength(1);
  });

  it("najpierw zadania jeszcze nieoglądane", () => {
    const out = selectTasks(
      all,
      { count: 3, difficulty: "any" },
      new Set(["a", "b"]),
      seq([0.1, 0.9, 0.5]),
    );
    expect(out.map((t) => t.id)).toHaveLength(3);
    expect(out.map((t) => t.id).sort()).toEqual(["c", "d", "e"]);
  });

  it("dopełnia widzianymi, gdy brakuje nieoglądanych", () => {
    const out = selectTasks(
      all,
      { count: 4, difficulty: "any" },
      new Set(["a", "b", "c"]),
    );
    expect(out).toHaveLength(4);
    expect(
      out
        .slice(0, 2)
        .map((t) => t.id)
        .sort(),
    ).toEqual(["d", "e"]);
  });

  it("zwraca mniej, gdy nie ma wystarczająco zadań; nie duplikuje", () => {
    const out = selectTasks(all, { count: 10, difficulty: "any" });
    expect(out).toHaveLength(5);
    expect(new Set(out.map((t) => t.id)).size).toBe(5);
    expect(selectTasks([], { count: 3, difficulty: "any" })).toEqual([]);
  });
});

describe("pickWeakTopics", () => {
  const rows = [
    { topic_id: "t1", mastery_pct: 90 },
    { topic_id: "t2", mastery_pct: 30 },
    { topic_id: "t3", mastery_pct: 60 },
    { topic_id: "t4", mastery_pct: 10 },
    { topic_id: "t5", mastery_pct: 79.9 },
    { topic_id: "t6", mastery_pct: 80 },
  ];
  it("wybiera działy poniżej progu od najsłabszego", () => {
    expect(pickWeakTopics(rows, new Set(rows.map((r) => r.topic_id)))).toEqual([
      "t4",
      "t2",
      "t3",
      "t5",
    ]);
  });
  it("pomija działy bez zadań i respektuje limit", () => {
    expect(pickWeakTopics(rows, new Set(["t2", "t3"]))).toEqual(["t2", "t3"]);
    expect(pickWeakTopics(rows, new Set(rows.map((r) => r.topic_id)), 2)).toEqual([
      "t4",
      "t2",
    ]);
  });
  it("brak danych → pusta lista", () => {
    expect(pickWeakTopics([], new Set())).toEqual([]);
  });
});

describe("konfiguracja testu", () => {
  it("wartości domyślne", () => {
    expect(TestConfigSchema.parse({})).toEqual({
      feedback: "learn",
      difficulty: "any",
      topicIds: [],
      weak: false,
      count: 10,
    });
  });
  it("odrzuca liczbę zadań spoza zakresu", () => {
    expect(TestConfigSchema.safeParse({ count: 0 }).success).toBe(false);
    expect(TestConfigSchema.safeParse({ count: 31 }).success).toBe(false);
  });
  it("parseAttemptConfig toleruje śmieci i null", () => {
    expect(parseAttemptConfig(null).feedback).toBe("learn");
    expect(parseAttemptConfig({ count: "x" }).count).toBe(10);
    expect(parseAttemptConfig({ feedback: "exam", count: 5 })).toMatchObject({
      feedback: "exam",
      count: 5,
    });
  });
});

describe("Stopwatch", () => {
  it("mierzy czas i pomija pauzy", () => {
    let t = 0;
    const sw = new Stopwatch(() => t);
    sw.start();
    t = 4000;
    sw.pause();
    t = 60000; // karta w tle
    sw.resume();
    t = 63000;
    expect(sw.elapsedSeconds()).toBe(7);
  });
  it("start zeruje, pause jest idempotentne", () => {
    let t = 0;
    const sw = new Stopwatch(() => t);
    sw.start();
    t = 2000;
    sw.pause();
    sw.pause();
    expect(sw.elapsedSeconds()).toBe(2);
    sw.start();
    t = 2500;
    expect(sw.elapsedSeconds()).toBe(1); // 0,5 s zaokrąglone
  });
  it("przed startem zwraca 0", () => {
    expect(new Stopwatch(() => 1000).elapsedSeconds()).toBe(0);
  });
});
