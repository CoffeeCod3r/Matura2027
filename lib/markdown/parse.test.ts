// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "./parse";

describe("parseInline", () => {
  it("rozpoznaje wzory, pogrubienie, kursywę i kod", () => {
    expect(parseInline("Funkcja $f(x) = 2x$ jest **rosnąca** i *liniowa* `a>0`")).toEqual(
      [
        { t: "text", v: "Funkcja " },
        { t: "math", tex: "f(x) = 2x" },
        { t: "text", v: " jest " },
        { t: "bold", children: [{ t: "text", v: "rosnąca" }] },
        { t: "text", v: " i " },
        { t: "italic", children: [{ t: "text", v: "liniowa" }] },
        { t: "text", v: " " },
        { t: "code", v: "a>0" },
      ],
    );
  });

  it("traktuje samotny $ i \\$ jako zwykły tekst (ceny)", () => {
    expect(parseInline("Koszt to 5$ lub 7$")).toEqual([
      { t: "text", v: "Koszt to 5$ lub 7$" },
    ]);
    expect(parseInline("\\$5 i \\$6")).toEqual([{ t: "text", v: "$5 i $6" }]);
  });

  it("nie parsuje wzoru ze spacją przy ogranicznikach", () => {
    expect(parseInline("$ x $")).toEqual([{ t: "text", v: "$ x $" }]);
  });

  it("zachowuje ukośniki LaTeX wewnątrz wzoru", () => {
    expect(parseInline("$\\frac{1}{2}$")).toEqual([{ t: "math", tex: "\\frac{1}{2}" }]);
  });

  it("zamienia nowe linie na <br>", () => {
    expect(parseInline("a\nb")).toEqual([
      { t: "text", v: "a" },
      { t: "br" },
      { t: "text", v: "b" },
    ]);
  });

  it("nie domknięte znaczniki zostają tekstem", () => {
    expect(parseInline("**abc")).toEqual([{ t: "text", v: "**abc" }]);
  });
});

describe("parseMarkdown", () => {
  it("dzieli na akapity i listy", () => {
    const blocks = parseMarkdown("Pierwszy.\n\n- a\n- b\n\nOstatni.");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list", "paragraph"]);
    expect(blocks[1]).toMatchObject({
      type: "list",
      items: [[{ t: "text", v: "a" }], [{ t: "text", v: "b" }]],
    });
  });

  it("wyodrębnia wzór blokowy $$…$$", () => {
    const blocks = parseMarkdown("Wzór:\n\n$$x = \\frac{-b}{2a}$$\n\nkoniec");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "math", "paragraph"]);
    expect(blocks[1]).toEqual({ type: "math", tex: "x = \\frac{-b}{2a}" });
  });

  it("pusty tekst → brak bloków", () => {
    expect(parseMarkdown("  \n\n ")).toEqual([]);
  });
});
