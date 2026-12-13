// @vitest-environment node
import { describe, expect, it } from "vitest";
import { openPdf, readPdf, renderCrop } from "./pdf";
import { makePdf } from "./testing/make-pdf";

const pdf = makePdf([
  {
    lines: [
      { text: "Egzamin maturalny - naglowek", y: 800 },
      { text: "Zadanie 1. (0-1)", y: 740 },
      { text: "Wskaz poprawna odpowiedz.", y: 722 },
      { text: "A. pierwsza", y: 700 },
      { text: "Strona 1 z 2", y: 30 },
    ],
    images: [{ x: 100, y: 450, w: 150, h: 100, rgb: [255, 0, 0] }],
  },
  {
    lines: [
      { text: "Egzamin maturalny - naglowek", y: 800 },
      { text: "Zadanie 2. (0-2)", y: 740 },
      { text: "Strona 2 z 2", y: 30 },
    ],
  },
]);

describe("readPdf (pdfjs)", () => {
  it("czyta linie z pozycjami, wykrywa rysunek rastrowy", async () => {
    const content = await readPdf(pdf);
    expect(content.pages).toBe(2);
    expect(content.lines.map((l) => l.text)).toContain("Zadanie 1. (0-1)");
    expect(content.lines.find((l) => l.text.startsWith("Zadanie 2"))!.page).toBe(2);
    expect(content.images).toHaveLength(1);
    expect(content.images[0]!.rect).toMatchObject({ x: 100, y: 450, w: 150, h: 100 });
  });

  it("usuwa nagłówki i numery stron", async () => {
    const content = await readPdf(pdf);
    const texts = content.lines.map((l) => l.text);
    expect(texts.some((t) => t.startsWith("Strona"))).toBe(false);
    expect(content.removedRepeated).toBeGreaterThanOrEqual(2);
  });

  it("renderuje wycinek strony do PNG", async () => {
    const opened = await openPdf(pdf);
    const png = await renderCrop(opened, 1, { x: 100, y: 450, w: 150, h: 100 });
    expect(Array.from(png.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(png.length).toBeGreaterThan(100);
  });
});
