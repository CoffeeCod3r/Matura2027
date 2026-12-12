// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolveAssetUrl } from "./assets";
import { countWords, wordRangeStatus } from "../text/words";

const base = "http://127.0.0.1:54321";

describe("resolveAssetUrl", () => {
  it("składa publiczny adres Storage", () => {
    expect(resolveAssetUrl("matematyka-pp/w 1.svg", `${base}/`)).toBe(
      `${base}/storage/v1/object/public/task-assets/matematyka-pp/w%201.svg`,
    );
  });
  it("przepuszcza http(s) bez zmian", () => {
    expect(resolveAssetUrl("https://cdn.example/a.png", base)).toBe(
      "https://cdn.example/a.png",
    );
  });
  it.each([
    "../x.png",
    "/etc/passwd",
    "javascript:alert(1)",
    "a\\b.png",
    "data:image/png;base64,AA",
  ])("odrzuca niebezpieczną ścieżkę %s", (url) =>
    expect(resolveAssetUrl(url, base)).toBeNull(),
  );
});

describe("licznik słów", () => {
  it("liczy słowa, ignoruje myślniki i puste ciągi", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  Ala ma  kota — i psa \n 2 razy ")).toBe(7);
    expect(countWords("zażółć gęślą jaźń")).toBe(3);
  });
  it("status zakresu", () => {
    expect(wordRangeStatus(5, 10, 20)).toBe("below");
    expect(wordRangeStatus(10, 10, 20)).toBe("ok");
    expect(wordRangeStatus(21, 10, 20)).toBe("above");
    expect(wordRangeStatus(500, 10)).toBe("ok");
    expect(wordRangeStatus(5)).toBe("none");
  });
});
