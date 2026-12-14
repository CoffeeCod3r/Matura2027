import { describe, expect, it } from "vitest";
import { dueSoon, formatInterval, previewIntervals, reviewCard } from "./fsrs";
import { parseCardImport, parseCsv } from "./import";
import { buildSides, CardFieldsSchema } from "./schemas";

const NOW = new Date("2026-12-14T10:00:00Z");

describe("FSRS", () => {
  it("nowa fiszka po „Dobrze” wchodzi w naukę (Learning) i wraca w ciągu minut", () => {
    const r = reviewCard(null, 3, NOW);
    expect(r.stateBefore).toBe(0);
    expect(r.next.state).toBe(1);
    expect(r.next.reps).toBe(1);
    expect(dueSoon(r.next, NOW)).toBe(true);
  });

  it("kolejne „Dobrze” wydłuża odstęp, a „Znowu” po przejściu do Review daje lapse", () => {
    let state = reviewCard(null, 3, NOW).next;
    let now = new Date(state.due);
    state = reviewCard(state, 3, now).next; // wyjście z nauki → Review
    expect(state.state).toBe(2);
    const first = state.scheduled_days;
    now = new Date(state.due);
    const second = reviewCard(state, 3, now);
    expect(second.next.scheduled_days).toBeGreaterThan(first);
    const failed = reviewCard(second.next, 1, new Date(second.next.due));
    expect(failed.next.lapses).toBe(1);
    expect(failed.next.state).toBe(3);
  });

  it("„Łatwe” odsuwa fiszkę dalej niż „Dobrze”, „Trudne” bliżej", () => {
    const base = reviewCard(
      reviewCard(null, 3, NOW).next,
      3,
      new Date("2026-12-14T10:15:00Z"),
    ).next;
    const at = new Date(base.due);
    const iv = previewIntervals(base, at);
    expect(iv[4].getTime()).toBeGreaterThan(iv[3].getTime());
    expect(iv[3].getTime()).toBeGreaterThanOrEqual(iv[2].getTime());
    expect(iv[1].getTime()).toBeLessThan(iv[2].getTime());
  });

  it("formatuje odstępy po polsku", () => {
    const t = (min: number) => new Date(NOW.getTime() + min * 60000);
    expect(formatInterval(NOW, t(10))).toBe("10 min");
    expect(formatInterval(NOW, t(180))).toBe("3 godz.");
    expect(formatInterval(NOW, t(60 * 24 * 5))).toBe("5 d");
    expect(formatInterval(NOW, t(60 * 24 * 60))).toBe("2 mies.");
  });
});

describe("buildSides", () => {
  it("słówko: tył = tłumaczenie + przykład", () => {
    const fields = CardFieldsSchema.parse({
      kind: "vocab",
      front: "reluctant",
      back: "niechętny",
      example: "He was reluctant to help.",
    });
    const sides = buildSides(fields);
    expect(sides.back).toContain("niechętny");
    expect(sides.back).toContain("He was reluctant to help.");
    expect(sides.data.example).toBe("He was reluctant to help.");
  });

  it("lektura: tył zawiera autora, epokę, problematykę i motywy", () => {
    const fields = CardFieldsSchema.parse({
      kind: "reading",
      front: "Dziady cz. III",
      author: "Adam Mickiewicz",
      epoch: "romantyzm",
      problems: ["walka o wolność", "mesjanizm"],
      motifs: ["Konrad", "więzienie"],
    });
    const { back } = buildSides(fields);
    expect(back).toContain("**Autor:** Adam Mickiewicz");
    expect(back).toContain("- mesjanizm");
    expect(back).toContain("Konrad, więzienie");
  });

  it("odrzuca puste pola", () => {
    expect(
      CardFieldsSchema.safeParse({ kind: "basic", front: " ", back: "x" }).success,
    ).toBe(false);
  });
});

describe("import CSV/JSON", () => {
  it("CSV: średnik, cudzysłowy i nowe linie w polu", () => {
    expect(parseCsv('a;b\n"x;1";"he said ""hi""\nline2"\n')).toEqual([
      ["a", "b"],
      ["x;1", 'he said "hi"\nline2'],
    ]);
  });

  it("CSV: różne typy fiszek w jednym pliku, listy po średniku/pionowej kresce", () => {
    const csv = [
      "kind,topic,front,back,example,author,epoch,problems,motifs",
      "basic,,Stolica Polski?,Warszawa,,,,,",
      "vocab,angielski-pp/1,reluctant,niechętny,He was reluctant.,,,,",
      'reading,polski-pp/2.6,Dziady cz. III,,,Adam Mickiewicz,romantyzm,"walka; mesjanizm",Konrad|więzienie',
    ].join("\n");
    const { rows, errors } = parseCardImport(csv, "csv");
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({ topic: "angielski-pp/1", fields: { kind: "vocab" } });
    const reading = rows[2]!.fields;
    expect(reading.kind === "reading" && reading.problems).toEqual([
      "walka",
      "mesjanizm",
    ]);
    expect(reading.kind === "reading" && reading.motifs).toEqual(["Konrad", "więzienie"]);
  });

  it("zgłasza błędy z numerem wiersza i nie przerywa pozostałych", () => {
    const json = JSON.stringify([
      { front: "A", back: "B" },
      { kind: "vocab", front: "x", back: "y" },
      { front: "A", back: "B", nieznane: 1 },
    ]);
    const { rows, errors } = parseCardImport(json, "json");
    expect(rows).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
    expect(errors[0]!.message).toContain("example");
    expect(errors[1]!.message).toContain("nieznane");
  });

  it("JSON przyjmuje też obiekt { cards: [...] } i odrzuca śmieci", () => {
    expect(
      parseCardImport('{"cards":[{"front":"a","back":"b","id":"k1"}]}', "json").rows[0]
        ?.externalId,
    ).toBe("k1");
    expect(parseCardImport("nie json", "json").errors[0]?.message).toBe(
      "niepoprawny JSON",
    );
    expect(parseCardImport('{"x":1}', "json").errors).toHaveLength(1);
  });
});
