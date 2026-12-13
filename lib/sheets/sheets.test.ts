// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseTaskPayload } from "../schemas";
import { buildTask, parseRubric, type BuildContext } from "./build";
import { classifyTask } from "./classify";
import { assignImages, convertFolder, parseSheetFolder } from "./convert";
import { groupLines, stripRepeated, toParagraphs } from "./lines";
import { parseRules } from "./rules";
import { parsePoints, segmentTasks } from "./segment";
import { assignTopic, slugify } from "./topic";
import type { Line, TextItem } from "./types";
import { makePdf } from "./testing/make-pdf";

let y = 800;
const L = (text: string, page = 1, yy?: number): Line => ({
  page,
  y: yy ?? (y -= 14),
  x: 50,
  text,
});
const lines = (texts: string[], page = 1) => {
  y = 800;
  return texts.map((t) => L(t, page));
};

describe("groupLines / stripRepeated / toParagraphs", () => {
  it("łączy fragmenty tej samej linii i sortuje od góry", () => {
    const items: TextItem[] = [
      { str: "świat", x: 90, y: 700, width: 30, height: 10 },
      { str: "Witaj", x: 50, y: 700.5, width: 30, height: 10 },
      { str: "Druga", x: 50, y: 680, width: 30, height: 10 },
    ];
    const out = groupLines(items, 1);
    expect(out.map((l) => l.text)).toEqual(["Witaj świat", "Druga"]);
  });

  it("usuwa powtarzające się nagłówki i numery stron", () => {
    const all = [1, 2, 3, 4].flatMap((p) => [
      L("Egzamin maturalny 2025", p, 820),
      L(`Strona ${p} z 4`, p, 20),
      L(`treść ${p} unikalna`, p, 400),
    ]);
    const out = stripRepeated(all, 4);
    expect(out.lines.map((l) => l.text)).toEqual([
      "treść 1 unikalna",
      "treść 2 unikalna",
      "treść 3 unikalna",
      "treść 4 unikalna",
    ]);
  });

  it("dzieli akapity po dużych odstępach i skleja dzielone wyrazy", () => {
    const input: Line[] = [
      { page: 1, y: 700, x: 0, text: "Pierwsza linia aka-" },
      { page: 1, y: 686, x: 0, text: "pitu ciąg dalszy." },
      { page: 1, y: 640, x: 0, text: "Nowy akapit." },
    ];
    expect(toParagraphs(input)).toEqual([
      "Pierwsza linia akapitu ciąg dalszy.",
      "Nowy akapit.",
    ]);
  });
});

describe("segmentTasks", () => {
  it("wykrywa zadania, punkty, części i materiał wspólny", () => {
    const seg = segmentTasks(
      lines([
        "Część I. Test",
        "Zadanie 1. (0–1)",
        "Wskaż poprawną odpowiedź.",
        "Zadania 2–3 dotyczą tekstu",
        "Tekst wspólny o morzu.",
        "Zadanie 2. (0–2)",
        "Treść drugiego.",
        "Zadanie 3. (0–1)",
        "Treść trzeciego.",
      ]),
    );
    expect(seg.tasks.map((t) => [t.number, t.points, t.part])).toEqual([
      [1, 1, "Część I — Test"],
      [2, 2, "Część I — Test"],
      [3, 1, "Część I — Test"],
    ]);
    expect(seg.tasks[1]!.shared[0]!.text).toContain("Tekst wspólny");
    expect(seg.tasks[0]!.shared).toHaveLength(0);
  });

  it("ignoruje fałszywe trafienia (numer nie rośnie)", () => {
    const seg = segmentTasks(
      lines([
        "Zadanie 1. (0–1)",
        "w treści: Zadanie 7. tak nie zaczyna się zadanie",
        "Zadanie 2. (0–1)",
        "dalej",
      ]),
    );
    expect(seg.tasks.map((t) => t.number)).toEqual([1, 2]);
  });

  it("ostrzega o brakującym numerze", () => {
    const seg = segmentTasks(lines(["Zadanie 1. (0–1)", "a", "Zadanie 3. (0–1)", "b"]));
    expect(seg.warnings.join()).toContain("brak zadania 2");
  });

  it("parsePoints rozpoznaje formaty", () => {
    expect(parsePoints("(0–2)")).toBe(2);
    expect(parsePoints("(3 pkt)")).toBe(3);
    expect(parsePoints("bez punktów")).toBeNull();
  });
});

const rawFrom = (texts: string[]) => segmentTasks(lines(texts)).tasks[0]!;

describe("classifyTask", () => {
  it("jednokrotny wybór", () => {
    const c = classifyTask(
      rawFrom([
        "Zadanie 1. (0–1)",
        "Wskaż poprawną odpowiedź.",
        "A. pierwsza",
        "B. druga",
        "C. trzecia",
        "D. czwarta",
      ]),
    );
    expect(c.type).toBe("closed_single");
    expect(c.options!.map((o) => o.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("prawda/fałsz", () => {
    const c = classifyTask(
      rawFrom([
        "Zadanie 2. (0–1)",
        "Oceń prawdziwość stwierdzeń. Zaznacz P, jeśli prawdziwe, albo F – jeśli fałszywe.",
        "1. Stwierdzenie jeden P F",
        "2. Stwierdzenie dwa P F",
      ]),
    );
    expect(c.type).toBe("true_false");
    expect(c.statements).toHaveLength(2);
    expect(c.statements![0]!.text).toBe("Stwierdzenie jeden");
  });

  it("dopasowanie", () => {
    const c = classifyTask(
      rawFrom([
        "Zadanie 3. (0–2)",
        "Dopasuj do każdego fragmentu właściwy tytuł.",
        "1. Fragment pierwszy",
        "2. Fragment drugi",
        "A. Tytuł x",
        "B. Tytuł y",
        "C. Tytuł z",
      ]),
    );
    expect(c.type).toBe("matching");
    expect(c.left).toHaveLength(2);
    expect(c.right).toHaveLength(3);
  });

  it("wypracowanie z limitem słów", () => {
    const c = classifyTask(
      rawFrom([
        "Zadanie 1. (0–35)",
        "Napisz rozprawkę na podany temat. Wypowiedź powinna liczyć nie mniej niż 300 słów.",
      ]),
    );
    expect(c.type).toBe("essay");
    expect(c.minWords).toBe(300);
  });

  it("otwarte i oznaczenie niepewności", () => {
    const c = classifyTask(rawFrom(["Zadanie 1. (0–1)", "Podaj przykład."]));
    expect(c.type).toBe("open_short");
    expect(c.notes.length).toBeGreaterThan(0);
  });
});

describe("parseRules", () => {
  it("czyta sekcje z „Rozwiązanie”, podzadania i pomija wymagania podstawy programowej", () => {
    const rules = parseRules(
      lines([
        "Zadanie 1. (0–1)",
        "Wymagania określone w podstawie programowej",
        "7. Kształcenie umiejętności czytania",
        "1 pkt – poprawna odpowiedź.",
        "0 pkt – odpowiedź niepoprawna.",
        "Rozwiązanie",
        "B",
        "Zadanie 2. (0–2)",
        "Rozwiązanie: P F",
        "Zadanie 3.1. (0–1)",
        "1 pkt – poprawne wyjaśnienie",
        "sensu zdania.",
        "Zadanie 3.2. (0–1)",
        "Rozwiązanie",
        "A1, B4",
      ]),
    );
    expect(rules.get("1")!.answer).toBe("B");
    expect(rules.get("1")!.text.startsWith("1 pkt")).toBe(true);
    expect(rules.get("1")!.text).not.toContain("Kształcenie");
    expect(rules.get("2")!.answer).toBe("PF");
    expect(rules.get("3.1")!.text).toContain("sensu zdania");
    expect(rules.get("3.2")!.answerRaw).toBe("A1, B4");
    expect(rules.get("3.2")!.answer).toBe("A1B4");
  });
});

describe("nagłówki arkusza CKE", () => {
  it("usuwa numery z marginesu i rozpoznaje podzadania oraz materiał wspólny", () => {
    const seg = segmentTasks(
      lines([
        "1. Zadanie 1. (0–1)",
        "Treść pierwszego.",
        "Zadanie 2. (0–2) 2.",
        "Treść drugiego.",
        "Zadanie 3.",
        "Wspólny tekst do podzadań.",
        "3.1. Zadanie 3.1. (0–1)",
        "Pierwsze podzadanie.",
        "Zadanie 3.2. (0–1) 3.2.",
        "Drugie podzadanie.",
      ]),
    );
    expect(seg.tasks.map((t) => [t.number, t.sub, t.points])).toEqual([
      [1, null, 1],
      [2, null, 2],
      [3, 1, 1],
      [3, 2, 1],
    ]);
    expect(seg.tasks[2]!.shared[0]!.text).toContain("Wspólny tekst");
    expect(seg.warnings).toEqual([]);
  });
});

describe("buildTask", () => {
  const ctx: BuildContext = {
    subject: "polski-pp",
    sheetKey: "polski-pp-2025-maj",
    folderRef: "polski-pp/2025-maj",
    topics: [{ code: "1.1", title: "Odbiór tekstów kultury" }],
    fallbackTopic: { code: "1.1", title: "Odbiór tekstów kultury" },
  };

  it("zamknięte z kluczem z zasad nie wymagają przeglądu i przechodzą Zod", () => {
    const raw = rawFrom([
      "Zadanie 1. (0–1)",
      "Wskaż poprawną odpowiedź dotyczącą tekstu o odbiorze tekstów kultury.",
      "A. a1",
      "B. b1",
      "C. c1",
    ]);
    const t = buildTask(
      raw,
      { label: "1", page: 1, text: "", answer: "B", points: 1 },
      ctx,
      [],
    );
    expect(t.type).toBe("closed_single");
    expect(t.answer_key).toEqual({ correct: "b" });
    expect(() =>
      parseTaskPayload({ type: t.type, content: t.content, answer_key: t.answer_key }),
    ).not.toThrow();
    expect(t.id).toBe("polski-pp-2025-maj-z01");
  });

  it("brak zasad → needs_review i nieopublikowane", () => {
    const raw = rawFrom(["Zadanie 1. (0–1)", "Wskaż.", "A. a", "B. b"]);
    const t = buildTask(raw, undefined, ctx, []);
    expect(t.needs_review).toBe(true);
    expect(t.published).toBe(false);
    expect(t.review_notes.join()).toContain("brak zadania w zasadach");
  });

  it("każdy wynik przechodzi Zod, także dla niepewnych typów", () => {
    for (const body of [
      ["Zadanie 1. (0–2)", "Opisz rolę metafory."],
      ["Zadanie 2. (0–35)", "Napisz rozprawkę, nie mniej niż 300 słów."],
      ["Zadanie 3. (0–1)", "Oceń. P F", "1. a P F", "2. b P F"],
    ]) {
      const t = buildTask(rawFrom(body), undefined, ctx, []);
      expect(() =>
        parseTaskPayload({ type: t.type, content: t.content, answer_key: t.answer_key }),
      ).not.toThrow();
    }
  });

  it("parseRubric czyta wiersze z punktami", () => {
    expect(parseRubric("Poprawna teza – 1 pkt\nUzasadnienie 2 pkt")).toEqual([
      { criterion: "Poprawna teza", points: 1 },
      { criterion: "Uzasadnienie", points: 2 },
    ]);
  });
});

describe("topic, folder, images", () => {
  it("assignTopic wymaga dwóch wspólnych rdzeni", () => {
    const topics = [
      { code: "a", title: "Funkcja kwadratowa i wykres" },
      { code: "b", title: "Ciągi liczbowe" },
    ];
    expect(assignTopic("narysuj wykres funkcji kwadratowej", topics)?.code).toBe("a");
    expect(assignTopic("zupełnie inny tekst", topics)).toBeNull();
  });

  it("slugify i parseSheetFolder", () => {
    expect(slugify("Maj Ąę 2025")).toBe("maj-ae-2025");
    expect(parseSheetFolder("content/sheets/polski-pp/2025-maj").slug).toBe(
      "polski-pp-2025-maj",
    );
    expect(() => parseSheetFolder("content/sheets/zly/2025-maj")).toThrow();
  });

  it("assignImages przypisuje rysunek do poprzedzającego zadania", () => {
    const seg = segmentTasks([
      { page: 1, y: 700, x: 0, text: "Zadanie 1. (0–1)" },
      { page: 1, y: 300, x: 0, text: "Zadanie 2. (0–1)" },
    ]);
    const owned = assignImages(seg.tasks, [
      { page: 1, rect: { x: 0, y: 450, w: 100, h: 100 } },
    ]);
    expect([...owned.keys()]).toEqual(["1"]);
  });
});

describe("convertFolder (PDF → zadania)", () => {
  it("konwertuje cały folder arkusza", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "sheets-"));
    const dir = path.join(root, "polski-pp", "2025-maj");
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(root, "curriculum"));
    fs.writeFileSync(
      path.join(root, "curriculum", "polski-pp.json"),
      JSON.stringify({
        subject: "polski-pp",
        version: 1,
        source: "test",
        nodes: [
          {
            cke_code: "1",
            title: "Odbior tekstow",
            children: [{ cke_code: "1.1", title: "Odbior tekstow kultury" }],
          },
        ],
      }),
    );
    fs.writeFileSync(
      path.join(dir, "arkusz.pdf"),
      makePdf([
        {
          lines: [
            { text: "Zadanie 1. (0-1)", y: 740 },
            { text: "Wskaz poprawna odpowiedz.", y: 722 },
            { text: "A. alfa", y: 704 },
            { text: "B. beta", y: 690 },
            { text: "Zadanie 2. (0-2)", y: 400 },
            { text: "Opisz funkcje metafory.", y: 382 },
          ],
          images: [{ x: 100, y: 450, w: 120, h: 90, rgb: [0, 0, 255] }],
        },
      ]),
    );
    fs.writeFileSync(
      path.join(dir, "zasady.pdf"),
      makePdf([
        {
          lines: [
            { text: "Zadanie 1. (0-1)", y: 760 },
            { text: "1 pkt - poprawna odpowiedz.", y: 740 },
            { text: "Rozwiazanie", y: 720 },
            { text: "B", y: 706 },
          ],
        },
      ]),
    );

    // strukturalny test przez moduł wejścia/wyjścia — bez bazy
    const result = await convertFolder(dir, {
      curriculumDir: path.join(root, "curriculum"),
    });
    expect(result.tasks.map((t) => t.type)).toEqual(["closed_single", "open_long"]);
    expect(result.tasks[0]!.answer_key).toEqual({ correct: "b" });
    expect(result.tasks[1]!.needs_review).toBe(true);
    expect(result.figures).toHaveLength(1);
    expect(result.figures[0]!.taskLabel).toBe("1");
    fs.rmSync(root, { recursive: true, force: true });
  });
});
