// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseTaskPayload, type TaskPayload } from "../schemas";
import {
  buildSelfGradeScheme,
  freePointOptions,
  gradeTask,
  isMistake,
  normalizeText,
  parseNumber,
  scoreSelfGrade,
  SelfGradeError,
  type AutoGrade,
} from "./index";

const opts = ["a", "b", "c", "d"].map((id) => ({ id, text: id.toUpperCase() }));

const task = (type: string, content: unknown, answer_key: unknown): TaskPayload =>
  parseTaskPayload({ type, content, answer_key });

const auto = (r: ReturnType<typeof gradeTask>): AutoGrade => {
  expect(r.kind).toBe("auto");
  return r as AutoGrade;
};

describe("closed_single", () => {
  const t = task("closed_single", { prompt: "?", options: opts }, { correct: "b" });

  it("poprawna odpowiedź daje pełne punkty", () => {
    const r = auto(gradeTask(t, { selected: "b" }, 1));
    expect(r).toMatchObject({ points: 1, outcome: "correct", marks: { b: "correct" } });
  });

  it("zła odpowiedź daje 0 i oznacza poprawną jako pominiętą", () => {
    const r = auto(gradeTask(t, { selected: "a" }, 1));
    expect(r).toMatchObject({
      points: 0,
      outcome: "incorrect",
      marks: { a: "incorrect", b: "missed" },
    });
  });

  it("skaluje punkty do max_points", () => {
    expect(auto(gradeTask(t, { selected: "b" }, 2)).points).toBe(2);
  });

  it.each([null, undefined, {}, { selected: 5 }, "b", []])(
    "brak/niepoprawna odpowiedź (%j) = 0",
    (response) => {
      expect(auto(gradeTask(t, response, 1))).toMatchObject({
        points: 0,
        outcome: "incorrect",
      });
    },
  );
});

describe("closed_multi — punktacja częściowa", () => {
  const t = task("closed_multi", { prompt: "?", options: opts }, { correct: ["a", "c"] });
  const grade = (selected: string[], max = 2) => auto(gradeTask(t, { selected }, max));

  it("wszystkie poprawne = max", () => {
    expect(grade(["a", "c"])).toMatchObject({ points: 2, outcome: "correct" });
    expect(grade(["c", "a"]).points).toBe(2); // kolejność bez znaczenia
  });

  it("część poprawnych, bez błędnych = proporcjonalnie", () => {
    expect(grade(["a"])).toMatchObject({
      points: 1,
      outcome: "partial",
      marks: { a: "correct", c: "missed" },
    });
  });

  it("błędne zaznaczenie odejmuje punkty", () => {
    expect(grade(["a", "b"]).points).toBe(0); // 1 trafiony − 1 błędny
    expect(grade(["a", "c", "b"]).points).toBe(1); // (2 − 1)/2 · 2
  });

  it("wynik nigdy nie jest ujemny", () => {
    expect(grade(["b", "d"]).points).toBe(0);
    expect(grade(["b", "d"]).outcome).toBe("incorrect");
  });

  it("zaznaczenie wszystkiego nie jest pełnym wynikiem", () => {
    const r = grade(["a", "b", "c", "d"]);
    expect(r.points).toBe(0); // (2 − 2)/2
    expect(r.outcome).toBe("incorrect");
  });

  it("puste zaznaczenie = 0, duplikaty są ignorowane", () => {
    expect(grade([]).points).toBe(0);
    expect(grade(["a", "a", "c"]).points).toBe(2);
  });

  it("zaokrągla do 2 miejsc", () => {
    const t3 = task(
      "closed_multi",
      { prompt: "?", options: opts },
      { correct: ["a", "b", "c"] },
    );
    expect(auto(gradeTask(t3, { selected: ["a"] }, 1)).points).toBe(0.33);
    expect(auto(gradeTask(t3, { selected: ["a", "b"] }, 1)).points).toBe(0.67);
  });
});

describe("true_false — punktacja częściowa", () => {
  const statements = ["1", "2", "3", "4"].map((id) => ({ id, text: `S${id}` }));
  const key = {
    verdicts: [
      { id: "1", value: true },
      { id: "2", value: false },
      { id: "3", value: true },
      { id: "4", value: false },
    ],
  };
  const t = task("true_false", { prompt: "?", statements }, key);
  const verdicts = (values: Record<string, boolean>) => ({
    verdicts: Object.entries(values).map(([id, value]) => ({ id, value })),
  });

  it("komplet poprawnych = max", () => {
    const r = auto(
      gradeTask(t, verdicts({ "1": true, "2": false, "3": true, "4": false }), 4),
    );
    expect(r).toMatchObject({ points: 4, outcome: "correct" });
  });

  it("każda poprawna pozycja daje 1/n", () => {
    const r = auto(
      gradeTask(t, verdicts({ "1": true, "2": true, "3": true, "4": false }), 4),
    );
    expect(r).toMatchObject({
      points: 3,
      outcome: "partial",
      marks: { "1": "correct", "2": "incorrect" },
    });
  });

  it("brakująca ocena to błąd (missed)", () => {
    const r = auto(gradeTask(t, verdicts({ "1": true }), 4));
    expect(r.points).toBe(1);
    expect(r.marks["2"]).toBe("missed");
  });

  it("wszystko odwrotnie = 0; nieznane id ignorowane", () => {
    const r = auto(
      gradeTask(
        t,
        verdicts({ "1": false, "2": true, "3": false, "4": true, zzz: true }),
        4,
      ),
    );
    expect(r).toMatchObject({ points: 0, outcome: "incorrect" });
  });

  it("skaluje do ułamkowego max_points", () => {
    expect(auto(gradeTask(t, verdicts({ "1": true, "2": false }), 1)).points).toBe(0.5);
  });
});

describe("matching — punktacja częściowa", () => {
  const t = task(
    "matching",
    {
      prompt: "?",
      left: [
        { id: "1", text: "x" },
        { id: "2", text: "y" },
        { id: "3", text: "z" },
      ],
      right: opts,
    },
    {
      pairs: [
        { left: "1", right: "a" },
        { left: "2", right: "b" },
        { left: "3", right: "c" },
      ],
    },
  );
  const pairs = (p: [string, string][]) => ({
    pairs: p.map(([left, right]) => ({ left, right })),
  });

  it("wszystkie pary = max", () => {
    expect(
      auto(
        gradeTask(
          t,
          pairs([
            ["1", "a"],
            ["2", "b"],
            ["3", "c"],
          ]),
          3,
        ),
      ),
    ).toMatchObject({ points: 3, outcome: "correct" });
  });

  it("część par = proporcjonalnie, błędne nie odejmują", () => {
    const r = auto(
      gradeTask(
        t,
        pairs([
          ["1", "a"],
          ["2", "d"],
        ]),
        3,
      ),
    );
    expect(r).toMatchObject({
      points: 1,
      outcome: "partial",
      marks: { "1": "correct", "2": "incorrect", "3": "missed" },
    });
  });

  it("dla powtórzonego lewego elementu liczy się ostatnia para", () => {
    expect(
      auto(
        gradeTask(
          t,
          pairs([
            ["1", "d"],
            ["1", "a"],
          ]),
          3,
        ),
      ).points,
    ).toBe(1);
    expect(
      auto(
        gradeTask(
          t,
          pairs([
            ["1", "a"],
            ["1", "d"],
          ]),
          3,
        ),
      ).points,
    ).toBe(0);
  });

  it("brak odpowiedzi = 0", () => {
    expect(auto(gradeTask(t, null, 3)).points).toBe(0);
  });
});

describe("open_short — ocena automatyczna", () => {
  const numeric = (
    accepted: string[],
    extra: Record<string, unknown> = {},
    content: Record<string, unknown> = {},
  ) =>
    task(
      "open_short",
      { prompt: "?", answerFormat: "number", ...content },
      { accepted, ...extra },
    );
  const grade = (t: TaskPayload, text: string, max = 1) =>
    auto(gradeTask(t, { text }, max));

  it("liczby: przecinek dziesiętny, spacje, minus typograficzny", () => {
    const t = numeric(["-2.5"]);
    expect(grade(t, "-2,5").points).toBe(1);
    expect(grade(t, " −2.5 ").points).toBe(1);
    expect(grade(t, "2,5").points).toBe(0);
  });

  it("liczby: ułamki zwykłe", () => {
    expect(grade(numeric(["0.5"]), "1/2").points).toBe(1);
    expect(grade(numeric(["1/3"]), "0,3333", 1).points).toBe(0);
  });

  it("liczby: tolerancja", () => {
    const t = numeric(["3.14"], { numericTolerance: 0.01 });
    expect(grade(t, "3,15").points).toBe(1);
    expect(grade(t, "3,2").points).toBe(0);
  });

  it("liczby: jednostka jest ignorowana", () => {
    const t = numeric(["12"], {}, { unit: "cm" });
    expect(grade(t, "12 cm").points).toBe(1);
    expect(grade(t, "12CM").points).toBe(1);
  });

  it("liczby: tekst zamiast liczby = 0, wiele akceptowanych wartości", () => {
    const t = numeric(["2", "-2"]);
    expect(grade(t, "dwa").points).toBe(0);
    expect(grade(t, "-2").points).toBe(1);
    expect(grade(t, "").points).toBe(0);
  });

  it("tekst: ignoruje wielkość liter, spacje i końcową kropkę", () => {
    const t = task("open_short", { prompt: "?" }, { accepted: ["Mickiewicz"] });
    expect(grade(t, "  mickiewicz. ").points).toBe(1);
    expect(grade(t, "Słowacki").points).toBe(0);
  });

  it("tekst: caseSensitive", () => {
    const t = task(
      "open_short",
      { prompt: "?" },
      { accepted: ["Pi"], caseSensitive: true },
    );
    expect(grade(t, "Pi").points).toBe(1);
    expect(grade(t, "pi").points).toBe(0);
  });

  it("wyrażenie: ignoruje spacje", () => {
    const t = task(
      "open_short",
      { prompt: "?", answerFormat: "expression" },
      { accepted: ["2x+1"] },
    );
    expect(grade(t, "2x + 1").points).toBe(1);
    expect(grade(t, "2x - 1").points).toBe(0);
  });

  it("skaluje do max_points", () => {
    expect(grade(numeric(["1"]), "1", 3).points).toBe(3);
  });
});

describe("zadania oceniane samodzielnie", () => {
  const cases: [string, unknown, unknown][] = [
    [
      "open_long",
      { prompt: "?" },
      { rubric: [{ criterion: "c", points: 1 }], modelAnswer: "m" },
    ],
    [
      "essay",
      { prompt: "?", form: "rozprawka" },
      {
        criteria: [
          {
            id: "k",
            name: "K",
            maxPoints: 1,
            descriptors: [{ points: 1, description: "d" }],
          },
        ],
      },
    ],
    [
      "code",
      { prompt: "?", language: "python" },
      { tests: [{ input: "1", expectedOutput: "1" }] },
    ],
    [
      "sql",
      { prompt: "?", setupSql: "select 1" },
      { expectedResult: { columns: ["a"], rows: [[1]] } },
    ],
  ];
  it.each(cases)("%s zwraca kind=self", (type, content, key) => {
    expect(gradeTask(task(type, content, key), { text: "x" }, 4)).toEqual({
      kind: "self",
      maxPoints: 4,
    });
  });
});

describe("helpery", () => {
  it("parseNumber", () => {
    expect(parseNumber("1 000,5")).toBe(1000.5);
    expect(parseNumber("+3")).toBe(3);
    expect(parseNumber("1/0")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("1.2.3")).toBeNull();
  });
  it("normalizeText", () => {
    expect(
      normalizeText("  Ala  MA kota. ", { caseSensitive: false, ignoreSpaces: false }),
    ).toBe("ala ma kota");
    expect(normalizeText("Ala ma", { caseSensitive: true, ignoreSpaces: true })).toBe(
      "Alama",
    );
    expect(normalizeText("ŁÓDŹ", { caseSensitive: false, ignoreSpaces: false })).toBe(
      "łódź",
    );
  });
  it("isMistake: tylko niepełny wynik", () => {
    expect(isMistake(1, 1)).toBe(false);
    expect(isMistake(0.5, 1)).toBe(true);
    expect(isMistake(0, 2)).toBe(true);
  });
});

describe("samoocena", () => {
  const longTask = task(
    "open_long",
    { prompt: "?" },
    {
      rubric: [
        { criterion: "Metoda", points: 1 },
        { criterion: "Obliczenia", points: 1 },
        { criterion: "Wynik", points: 1 },
      ],
      modelAnswer: "m",
    },
  );
  const essayTask = task(
    "essay",
    { prompt: "?", form: "rozprawka" },
    {
      criteria: [
        {
          id: "teza",
          name: "Teza",
          maxPoints: 2,
          descriptors: [
            { points: 2, description: "pełna" },
            { points: 1, description: "częściowa" },
          ],
        },
        {
          id: "jezyk",
          name: "Język",
          maxPoints: 1,
          descriptors: [{ points: 1, description: "poprawny" }],
        },
      ],
    },
  );

  it("open_long: lista kontrolna z kryteriów", () => {
    const scheme = buildSelfGradeScheme(longTask, 3)!;
    expect(scheme.kind).toBe("checklist");
    expect(scoreSelfGrade(scheme, { kind: "checklist", checked: ["0", "2"] })).toBe(2);
    expect(scoreSelfGrade(scheme, { kind: "checklist", checked: [] })).toBe(0);
    expect(
      scoreSelfGrade(scheme, { kind: "checklist", checked: ["0", "0", "1", "2"] }),
    ).toBe(3);
  });

  it("wynik jest ograniczony do max_points", () => {
    const scheme = buildSelfGradeScheme(longTask, 2)!;
    expect(scoreSelfGrade(scheme, { kind: "checklist", checked: ["0", "1", "2"] })).toBe(
      2,
    );
  });

  it("odrzuca nieznane pozycje i zły rodzaj oceny", () => {
    const scheme = buildSelfGradeScheme(longTask, 3)!;
    expect(() => scoreSelfGrade(scheme, { kind: "checklist", checked: ["9"] })).toThrow(
      SelfGradeError,
    );
    expect(() => scoreSelfGrade(scheme, { kind: "free", points: 1 })).toThrow(
      SelfGradeError,
    );
  });

  it("essay: poziomy punktowe per kryterium", () => {
    const scheme = buildSelfGradeScheme(essayTask, 3)!;
    expect(scheme.kind).toBe("levels");
    expect(
      scoreSelfGrade(scheme, { kind: "levels", values: { teza: 1, jezyk: 1 } }),
    ).toBe(2);
    expect(scoreSelfGrade(scheme, { kind: "levels", values: { teza: 2 } })).toBe(2); // brak = 0
    expect(scoreSelfGrade(scheme, { kind: "levels", values: {} })).toBe(0);
  });

  it("essay: odrzuca punkty spoza deskryptorów", () => {
    const scheme = buildSelfGradeScheme(essayTask, 3)!;
    expect(() =>
      scoreSelfGrade(scheme, { kind: "levels", values: { teza: 1.5 } }),
    ).toThrow(SelfGradeError);
    expect(() =>
      scoreSelfGrade(scheme, { kind: "levels", values: { jezyk: 2 } }),
    ).toThrow(SelfGradeError);
  });

  it("code: punkty proporcjonalnie do zaliczonych testów", () => {
    const t = task(
      "code",
      { prompt: "?", language: "python" },
      {
        tests: [
          { input: "1", expectedOutput: "1" },
          { input: "2", expectedOutput: "2", hidden: true },
          { input: "3", expectedOutput: "3" },
        ],
      },
    );
    const scheme = buildSelfGradeScheme(t, 3)!;
    expect(scheme.kind === "checklist" && scheme.items[1]!.label).toContain("ukryty");
    expect(scoreSelfGrade(scheme, { kind: "checklist", checked: ["0", "1"] })).toBe(2);
    expect(scoreSelfGrade(scheme, { kind: "checklist", checked: ["0"] })).toBe(1);
  });

  it("open_short i sql: wolny wybór punktów z dozwolonych wartości", () => {
    const short = task("open_short", { prompt: "?" }, { accepted: ["1"] });
    const scheme = buildSelfGradeScheme(short, 2)!;
    expect(scheme).toMatchObject({ kind: "free", options: [0, 1, 2] });
    expect(scoreSelfGrade(scheme, { kind: "free", points: 1 })).toBe(1);
    expect(() => scoreSelfGrade(scheme, { kind: "free", points: 1.5 })).toThrow(
      SelfGradeError,
    );
    expect(() => scoreSelfGrade(scheme, { kind: "free", points: 3 })).toThrow(
      SelfGradeError,
    );
  });

  it("freePointOptions: co 1 dla całkowitych, co 0,5 dla ułamkowych", () => {
    expect(freePointOptions(1)).toEqual([0, 1]);
    expect(freePointOptions(2.5)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
  });

  it("zadania zamknięte nie mają schematu samooceny", () => {
    const t = task("closed_single", { prompt: "?", options: opts }, { correct: "a" });
    expect(buildSelfGradeScheme(t, 1)).toBeNull();
  });
});
