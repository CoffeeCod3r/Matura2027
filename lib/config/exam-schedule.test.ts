import { describe, expect, it } from "vitest";
import { SubjectSchema } from "../subjects";
import {
  EXAM_SCHEDULE,
  EXAM_SCHEDULE_META,
  ExamScheduleEntrySchema,
  getSubjectRows,
} from "./exam-schedule";

describe("exam-schedule", () => {
  it("ma wpis dla każdego przedmiotu i poprawny kształt", () => {
    for (const slug of SubjectSchema.options) {
      expect(ExamScheduleEntrySchema.safeParse(EXAM_SCHEDULE[slug]).success).toBe(true);
    }
  });

  it("czasy trwania zgadzają się z wymaganiami", () => {
    expect(
      Object.fromEntries(
        Object.entries(EXAM_SCHEDULE).map(([k, v]) => [k, v.durationMin]),
      ),
    ).toEqual({
      "polski-pp": 240,
      "matematyka-pp": 180,
      "angielski-pp": 120,
      "angielski-pr": 150,
      "matematyka-pr": 180,
      "fizyka-pr": 210,
      "informatyka-pr": 210,
    });
  });

  it("terminy mieszczą się w oknie części pisemnej", () => {
    const { from, to } = EXAM_SCHEDULE_META.writtenRange;
    for (const { date } of Object.values(EXAM_SCHEDULE)) {
      expect(date >= from && date <= to).toBe(true);
    }
  });

  it("generuje 7 wierszy dla tabeli subjects", () => {
    expect(getSubjectRows()).toHaveLength(7);
  });
});
