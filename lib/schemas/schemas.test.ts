import { describe, expect, it } from "vitest";
import {
  TASK_SCHEMAS,
  TaskPayloadSchema,
  TaskTypeSchema,
  parseResponse,
  parseTaskPayload,
} from "./index";

const opts = [
  { id: "a", text: "Jeden" },
  { id: "b", text: "Dwa" },
  { id: "c", text: "Trzy" },
];

const valid = {
  closed_single: {
    content: { prompt: "Ile to $1+1$?", options: opts },
    answer_key: { correct: "b" },
  },
  closed_multi: {
    content: { prompt: "Które są parzyste?", options: opts },
    answer_key: { correct: ["b"] },
  },
  true_false: {
    content: {
      prompt: "Oceń",
      statements: [
        { id: "1", text: "A" },
        { id: "2", text: "B" },
      ],
    },
    answer_key: {
      verdicts: [
        { id: "1", value: true },
        { id: "2", value: false },
      ],
    },
  },
  matching: {
    content: {
      prompt: "Połącz",
      left: [
        { id: "1", text: "x" },
        { id: "2", text: "y" },
      ],
      right: opts,
    },
    answer_key: {
      pairs: [
        { left: "1", right: "a" },
        { left: "2", right: "c" },
      ],
    },
  },
  open_short: { content: { prompt: "Wynik?" }, answer_key: { accepted: ["42"] } },
  open_long: {
    content: { prompt: "Uzasadnij" },
    answer_key: {
      rubric: [{ criterion: "Poprawna metoda", points: 2 }],
      modelAnswer: "Wzór",
    },
  },
  essay: {
    content: { prompt: "Rozprawka", form: "rozprawka", minWords: 200, maxWords: 400 },
    answer_key: {
      criteria: [
        {
          id: "k1",
          name: "Realizacja",
          maxPoints: 2,
          descriptors: [{ points: 2, description: "Pełna" }],
        },
      ],
    },
  },
  code: {
    content: { prompt: "Suma", language: "python" },
    answer_key: { tests: [{ input: "1 2", expectedOutput: "3" }] },
  },
  sql: {
    content: { prompt: "Wybierz", setupSql: "create table t(a int);" },
    answer_key: { expectedResult: { columns: ["a"], rows: [[1]] } },
  },
} as const;

describe("schematy zadań", () => {
  it("pokrywają wszystkie typy z task_type", () => {
    expect(Object.keys(TASK_SCHEMAS).sort()).toEqual([...TaskTypeSchema.options].sort());
    expect(Object.keys(valid).sort()).toEqual([...TaskTypeSchema.options].sort());
  });

  it.each(TaskTypeSchema.options)("akceptuje poprawne zadanie: %s", (type) => {
    expect(() => parseTaskPayload({ type, ...valid[type] })).not.toThrow();
  });

  it.each(TaskTypeSchema.options)("odrzuca pusty content: %s", (type) => {
    expect(
      TaskPayloadSchema.safeParse({
        type,
        content: {},
        answerKey: valid[type].answer_key,
      }).success,
    ).toBe(false);
  });

  it("odrzuca klucz wskazujący nieistniejącą opcję", () => {
    const bad = {
      type: "closed_single",
      content: valid.closed_single.content,
      answer_key: { correct: "z" },
    };
    expect(() => parseTaskPayload(bad)).toThrow();
  });

  it("odrzuca dobieranie bez pary dla każdego elementu", () => {
    const bad = { ...valid.matching, answer_key: { pairs: [{ left: "1", right: "a" }] } };
    expect(() => parseTaskPayload({ type: "matching", ...bad })).toThrow();
  });

  it("odrzuca nieznany typ", () => {
    expect(() =>
      parseTaskPayload({ type: "nieznany", content: {}, answer_key: {} }),
    ).toThrow();
  });

  it("waliduje odpowiedź ucznia wg typu", () => {
    expect(parseResponse("closed_single", { selected: "a" })).toEqual({ selected: "a" });
    expect(() => parseResponse("sql", { selected: "a" })).toThrow();
  });
});
