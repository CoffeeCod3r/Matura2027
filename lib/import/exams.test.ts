// @vitest-environment node
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseExamFile } from "./exams";
import { loadContent } from "./load";
import { crossValidate, type ContentBundle } from "./validate";

const good = {
  id: "mat-pp-test-1",
  title: "Arkusz",
  tasks: ["a", { task: "b", part: "Część 2" }],
};

describe("parseExamFile", () => {
  it("parsuje arkusz i bierze domyślny czas z harmonogramu", () => {
    const { value, issues } = parseExamFile("matematyka-pp/a.json", good);
    expect(issues).toEqual([]);
    expect(value).toMatchObject({
      subject: "matematyka-pp",
      duration_min: 180,
      source: "own",
      published: true,
    });
    expect(value!.tasks).toEqual([
      { externalId: "a", part: null },
      { externalId: "b", part: "Część 2" },
    ]);
  });

  it("polski PP ma 240 minut, własny czas ma pierwszeństwo", () => {
    expect(parseExamFile("polski-pp/a.json", good).value!.duration_min).toBe(240);
    expect(
      parseExamFile("polski-pp/a.json", { ...good, duration_min: 1 }).value!.duration_min,
    ).toBe(1);
  });

  it("odrzuca zły folder, zły slug, pusty arkusz i duplikaty zadań", () => {
    expect(parseExamFile("a.json", good).issues[0]!.message).toContain("content/exams");
    expect(
      parseExamFile("matematyka-pp/a.json", { ...good, id: "Zły Slug" }).issues,
    ).not.toEqual([]);
    expect(
      parseExamFile("matematyka-pp/a.json", { ...good, tasks: [] }).issues,
    ).not.toEqual([]);
    expect(
      parseExamFile("matematyka-pp/a.json", { ...good, tasks: ["a", "a"] }).issues[0]!
        .message,
    ).toContain("więcej niż raz");
  });

  it("karta wzorów wymaga pliku formula_sheet", () => {
    const { issues } = parseExamFile("matematyka-pp/a.json", {
      ...good,
      aids: ["karta-wzorow"],
    });
    expect(issues[0]!.message).toContain("formula_sheet");
  });
});

describe("walidacja arkuszy względem treści", () => {
  const bundle = loadContent(path.resolve(__dirname, "../../content"));

  it("repozytoryjne arkusze są spójne (zadania i karta wzorów istnieją)", () => {
    expect(bundle.exams!.length).toBeGreaterThanOrEqual(2);
    expect(crossValidate(bundle)).toEqual([]);
  });

  it("wykrywa nieznane zadanie, zadanie z innego przedmiotu i brakujący plik karty", () => {
    const exam = bundle.exams!.find((e) => e.slug === "mat-pp-probny-1")!;
    const broken: ContentBundle = {
      ...bundle,
      exams: [
        {
          ...exam,
          formula_sheet: "matematyka-pp/nie-ma.pdf",
          tasks: [
            ...exam.tasks,
            { externalId: "nie-ma-takiego", part: null },
            { externalId: "pol-pp-egz-001", part: null },
          ],
        },
      ],
    };
    const messages = crossValidate(broken).map((i) => i.message);
    expect(messages.some((m) => m.includes("nie-ma-takiego"))).toBe(true);
    expect(
      messages.some((m) => m.includes("pol-pp-egz-001") && m.includes("przedmiotu")),
    ).toBe(true);
    expect(messages.some((m) => m.includes("nie-ma.pdf"))).toBe(true);
  });

  it("arkusz polski PP ma trzy części i wypracowanie z minimum 300 słów", () => {
    const pol = bundle.exams!.find((e) => e.subject === "polski-pp")!;
    expect(new Set(pol.tasks.map((t) => t.part)).size).toBe(3);
    expect(pol.duration_min).toBe(240);
    const essay = bundle.tasks.find(
      ({ task }) => task.external_id === "pol-pp-egz-004",
    )!.task;
    expect((essay.payload.content as { minWords?: number }).minWords).toBe(300);
  });
});
