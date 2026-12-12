// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { flattenCurriculum, parseCurriculum } from "./curriculum";
import { ImportValidationError } from "./issues";
import { parseLesson } from "./lessons";
import { loadContent } from "./load";
import { parseTaskFile } from "./tasks";
import { crossValidate, type ContentBundle } from "./validate";
import { writeBundle } from "./write";

const curriculum = (over: Record<string, unknown> = {}) => ({
  subject: "matematyka-pp",
  version: 1,
  source: "test",
  nodes: [
    {
      cke_code: "4",
      title: "Funkcje",
      children: [
        { cke_code: "4.1", title: "Pojęcie funkcji", verify: true },
        { cke_code: "4.3", title: "Funkcja liniowa" },
      ],
    },
  ],
  ...over,
});

const lessonSrc = (fm: string, body = "Treść $x$") => `---\n${fm}\n---\n\n${body}\n`;
const goodFm = "topic: matematyka-pp/4.3\ntitle: Funkcja liniowa\nest_minutes: 15";

const goodTask = {
  id: "mat-pp-test-001",
  topic: "matematyka-pp/4.3",
  type: "closed_single",
  content: {
    prompt: "Ile to $1+1$?",
    options: [
      { id: "a", text: "1" },
      { id: "b", text: "2" },
    ],
  },
  answer_key: { correct: "b" },
};

describe("curriculum", () => {
  it("akceptuje poprawny plik i spłaszcza drzewo (rodzic przed dzieckiem)", () => {
    const { value, issues } = parseCurriculum("c.json", curriculum(), "matematyka-pp");
    expect(issues).toEqual([]);
    const rows = flattenCurriculum(value!.file);
    expect(rows.map((r) => [r.cke_code, r.parent_code, r.depth])).toEqual([
      ["4", null, 0],
      ["4.1", "4", 1],
      ["4.3", "4", 1],
    ]);
    expect(rows[1]!.needs_verification).toBe(true);
    expect(rows[2]!.needs_verification).toBe(false);
  });

  it("odrzuca powtórzony cke_code", () => {
    const dup = curriculum({
      nodes: [{ cke_code: "1", title: "A", children: [{ cke_code: "1", title: "B" }] }],
    });
    expect(parseCurriculum("c.json", dup).issues[0]?.message).toContain(
      'powtórzony cke_code "1"',
    );
  });

  it.each([
    ["pusty kod", { cke_code: "", title: "A" }],
    ["kod z ukośnikiem", { cke_code: "1/2", title: "A" }],
    ["pusty tytuł", { cke_code: "1", title: " " }],
  ])("odrzuca węzeł: %s", (_name, node) => {
    expect(
      parseCurriculum("c.json", curriculum({ nodes: [node] })).issues.length,
    ).toBeGreaterThan(0);
  });

  it("odrzuca nieznany przedmiot, brak węzłów i niezgodność z nazwą pliku", () => {
    expect(
      parseCurriculum("c.json", curriculum({ subject: "chemia-pr" })).issues.length,
    ).toBeGreaterThan(0);
    expect(
      parseCurriculum("c.json", curriculum({ nodes: [] })).issues.length,
    ).toBeGreaterThan(0);
    expect(
      parseCurriculum("c.json", curriculum(), "fizyka-pr").issues[0]?.message,
    ).toContain("nie zgadza się");
  });
});

describe("lekcje (MDX + frontmatter)", () => {
  it("parsuje poprawną lekcję", () => {
    const { value, issues } = parseLesson(
      "matematyka-pp/funkcja-liniowa.mdx",
      lessonSrc(goodFm),
    );
    expect(issues).toEqual([]);
    expect(value).toMatchObject({
      slug: "funkcja-liniowa",
      topicRef: "matematyka-pp/4.3",
      est_minutes: 15,
      published: true,
      content_path: "matematyka-pp/funkcja-liniowa.mdx",
    });
  });

  it.each([
    ["brak tytułu", "topic: matematyka-pp/4.3"],
    ["zły format topic", "topic: 4.3\ntitle: X"],
    ["ujemne est_minutes", "topic: matematyka-pp/4.3\ntitle: X\nest_minutes: -5"],
    ["est_minutes jako tekst", "topic: matematyka-pp/4.3\ntitle: X\nest_minutes: dużo"],
  ])("odrzuca frontmatter: %s", (_name, fm) => {
    expect(
      parseLesson("matematyka-pp/a.mdx", lessonSrc(fm)).issues.length,
    ).toBeGreaterThan(0);
  });

  it("odrzuca lekcję bez frontmatter", () => {
    expect(
      parseLesson("matematyka-pp/a.mdx", "Sama treść").issues.length,
    ).toBeGreaterThan(0);
  });

  it("odrzuca topic z innego przedmiotu niż katalog", () => {
    const { issues } = parseLesson("fizyka-pr/a.mdx", lessonSrc(goodFm));
    expect(issues.some((i) => i.message.includes("a plik leży w"))).toBe(true);
  });

  it("odrzuca zły slug, zły katalog i pustą treść", () => {
    expect(
      parseLesson("matematyka-pp/Zły Slug.mdx", lessonSrc(goodFm)).issues.length,
    ).toBeGreaterThan(0);
    expect(parseLesson("a.mdx", lessonSrc(goodFm)).issues.length).toBeGreaterThan(0);
    expect(
      parseLesson("matematyka-pp/a.mdx", lessonSrc(goodFm, "  ")).issues.length,
    ).toBeGreaterThan(0);
  });

  it("zgłasza błąd składni YAML zamiast rzucać wyjątek", () => {
    const { issues } = parseLesson(
      "matematyka-pp/a.mdx",
      "---\ntopic: [niezamknięte\n---\ntreść",
    );
    expect(issues[0]?.message).toContain("frontmatter");
  });
});

describe("zadania (JSON)", () => {
  it("akceptuje poprawne zadanie i uzupełnia wartości domyślne", () => {
    const { value, issues } = parseTaskFile("matematyka-pp/a.json", [goodTask]);
    expect(issues).toEqual([]);
    expect(value[0]).toMatchObject({
      external_id: "mat-pp-test-001",
      max_points: 1,
      source: "own",
      published: true,
    });
  });

  it("odrzuca klucz odpowiedzi wskazujący nieistniejącą opcję", () => {
    const bad = { ...goodTask, answer_key: { correct: "z" } };
    const { issues } = parseTaskFile("matematyka-pp/a.json", [bad]);
    expect(issues[0]?.message).toContain("nie istnieje wśród opcji");
    expect(issues[0]?.file).toContain("mat-pp-test-001");
  });

  it("odrzuca niepoprawne content, typ i id", () => {
    expect(
      parseTaskFile("matematyka-pp/a.json", [{ ...goodTask, content: {} }]).issues.length,
    ).toBeGreaterThan(0);
    expect(
      parseTaskFile("matematyka-pp/a.json", [{ ...goodTask, type: "quiz" }]).issues
        .length,
    ).toBeGreaterThan(0);
    expect(
      parseTaskFile("matematyka-pp/a.json", [{ ...goodTask, id: "Zły ID" }]).issues
        .length,
    ).toBeGreaterThan(0);
  });

  it("odrzuca plik, który nie jest niepustą tablicą, oraz zły katalog/przedmiot", () => {
    expect(parseTaskFile("matematyka-pp/a.json", {}).issues.length).toBeGreaterThan(0);
    expect(parseTaskFile("matematyka-pp/a.json", []).issues.length).toBeGreaterThan(0);
    expect(
      parseTaskFile("fizyka-pr/a.json", [goodTask]).issues.some((i) =>
        i.message.includes("a plik leży w"),
      ),
    ).toBe(true);
  });
});

describe("walidacja krzyżowa", () => {
  const bundleFrom = (lessonTopic: string, taskTopic: string): ContentBundle => {
    const cur = parseCurriculum("c.json", curriculum()).value!;
    const lesson = parseLesson(
      "matematyka-pp/funkcja-liniowa.mdx",
      lessonSrc(goodFm),
    ).value!;
    const task = parseTaskFile("matematyka-pp/a.json", [goodTask]).value[0]!;
    return {
      curricula: [cur],
      lessons: [{ ...lesson, topicRef: lessonTopic }],
      tasks: [
        { file: "tasks/matematyka-pp/a.json", task: { ...task, topicRef: taskTopic } },
      ],
    };
  };

  it("przepuszcza spójną paczkę", () => {
    expect(crossValidate(bundleFrom("matematyka-pp/4.3", "matematyka-pp/4.1"))).toEqual(
      [],
    );
  });

  it("wykrywa nieznane działy w lekcjach i zadaniach", () => {
    const issues = crossValidate(bundleFrom("matematyka-pp/9.9", "matematyka-pp/8.8"));
    expect(issues.map((i) => i.message)).toEqual([
      expect.stringContaining("9.9"),
      expect.stringContaining("8.8"),
    ]);
  });

  it("wykrywa zduplikowane slugi lekcji i id zadań", () => {
    const b = bundleFrom("matematyka-pp/4.3", "matematyka-pp/4.3");
    b.lessons.push({ ...b.lessons[0]!, content_path: "matematyka-pp/inna.mdx" });
    b.tasks.push({ ...b.tasks[0]!, file: "tasks/matematyka-pp/b.json" });
    const messages = crossValidate(b).map((i) => i.message);
    expect(messages.some((m) => m.includes("slug"))).toBe(true);
    expect(messages.some((m) => m.includes("id zadania powtórzone"))).toBe(true);
  });
});

describe("loadContent", () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "maturator-content-"));
  const write = (dir: string, rel: string, data: string) => {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };

  it("zbiera WSZYSTKIE błędy z wielu plików w jednym ImportValidationError", () => {
    const dir = tmp();
    write(dir, "curriculum/matematyka-pp.json", "{ to nie jest json");
    write(dir, "lessons/matematyka-pp/a.mdx", lessonSrc("title: bez topic"));
    write(dir, "tasks/matematyka-pp/a.json", JSON.stringify([{ ...goodTask, id: "x" }]));
    try {
      loadContent(dir);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ImportValidationError);
      const files = (error as ImportValidationError).issues.map((i) => i.file);
      expect(files.some((f) => f.startsWith("curriculum/"))).toBe(true);
      expect(files.some((f) => f.includes("a.mdx"))).toBe(true);
      expect(files.some((f) => f.startsWith("tasks/") || f.includes("a.json"))).toBe(
        true,
      );
    }
  });

  it("ładuje poprawną zawartość", () => {
    const dir = tmp();
    write(dir, "curriculum/matematyka-pp.json", JSON.stringify(curriculum()));
    write(dir, "lessons/matematyka-pp/funkcja-liniowa.mdx", lessonSrc(goodFm));
    write(dir, "tasks/matematyka-pp/a.json", JSON.stringify([goodTask]));
    const bundle = loadContent(dir);
    expect([bundle.curricula.length, bundle.lessons.length, bundle.tasks.length]).toEqual(
      [1, 1, 1],
    );
  });

  it("content/ w repozytorium jest poprawny i ma 7 przedmiotów", () => {
    const bundle = loadContent(path.resolve(__dirname, "../../content"));
    expect(bundle.curricula.map((c) => c.file.subject).sort()).toEqual([
      "angielski-pp",
      "angielski-pr",
      "fizyka-pr",
      "informatyka-pr",
      "matematyka-pp",
      "matematyka-pr",
      "polski-pp",
    ]);
  });
});

describe("writeBundle (upsert po kluczu)", () => {
  type Call = { table: string; rows: Record<string, unknown>[]; onConflict: string };

  function fakeDb() {
    const calls: Call[] = [];
    let counter = 0;
    const db = {
      from(table: string) {
        if (table === "subjects") {
          return {
            select: async () => ({
              data: [{ id: "sub-1", slug: "matematyka-pp" }],
              error: null,
            }),
          };
        }
        return {
          upsert(rows: Record<string, unknown>[], opts: { onConflict: string }) {
            calls.push({ table, rows, onConflict: opts.onConflict });
            const result = {
              data: rows.map((r) => ({ id: `id-${++counter}`, cke_code: r.cke_code })),
              error: null,
            };
            return {
              select: async () => result,
              then: (res: (v: { error: null }) => void) => res({ error: null }),
            };
          },
        };
      },
    };
    return { db: db as never, calls };
  }

  it("zapisuje działy poziom po poziomie z poprawnym parent_id i kluczami upsertu", async () => {
    const bundle = loadContent(path.resolve(__dirname, "../../content"));
    const only: ContentBundle = {
      curricula: bundle.curricula.filter((c) => c.file.subject === "matematyka-pp"),
      lessons: bundle.lessons,
      tasks: bundle.tasks.filter((t) => t.task.topicRef.startsWith("matematyka-pp/")),
    };
    const { db, calls } = fakeDb();
    const summary = await writeBundle(db, only);

    const topics = calls.filter((c) => c.table === "topics");
    expect(topics).toHaveLength(2); // poziom 0 i poziom 1
    expect(topics[0]!.onConflict).toBe("subject_id,cke_code");
    expect(topics[0]!.rows.every((r) => r.parent_id === null)).toBe(true);
    expect(topics[1]!.rows.every((r) => typeof r.parent_id === "string")).toBe(true);
    expect(calls.find((c) => c.table === "lessons")!.onConflict).toBe("slug");
    expect(calls.find((c) => c.table === "tasks")!.onConflict).toBe("external_id");
    expect(summary).toEqual({ topics: 54, lessons: 1, tasks: 11, assets: 0, exams: 0 });
  });

  it("zgłasza błąd, gdy przedmiotu nie ma w bazie", async () => {
    const bundle = loadContent(path.resolve(__dirname, "../../content"));
    const { db } = fakeDb();
    await expect(
      writeBundle(db, { curricula: bundle.curricula, lessons: [], tasks: [] }),
    ).rejects.toThrow(/db:seed/);
  });
});

describe("odwołania do obrazków (content/assets)", () => {
  const withAsset = (
    url: string,
    assets: { path: string; file: string }[],
  ): ContentBundle => {
    const cur = parseCurriculum("c.json", curriculum()).value!;
    const task = parseTaskFile("matematyka-pp/a.json", [
      {
        ...goodTask,
        content: { ...goodTask.content, assets: [{ url, alt: "wykres" }] },
      },
    ]).value[0]!;
    return {
      curricula: [cur],
      lessons: [],
      tasks: [
        {
          file: "tasks/matematyka-pp/a.json",
          task: { ...task, topicRef: "matematyka-pp/4.3" },
        },
      ],
      assets,
    };
  };

  it("przepuszcza istniejący plik i adresy http(s)", () => {
    expect(
      crossValidate(
        withAsset("matematyka-pp/w.svg", [{ path: "matematyka-pp/w.svg", file: "/x" }]),
      ),
    ).toEqual([]);
    expect(crossValidate(withAsset("https://example.com/a.png", []))).toEqual([]);
  });

  it("wykrywa brakujący plik", () => {
    const messages = crossValidate(withAsset("matematyka-pp/brak.svg", [])).map(
      (i) => i.message,
    );
    expect(messages).toEqual([expect.stringContaining("brak.svg")]);
  });
});
