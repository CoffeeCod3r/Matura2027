import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isActivePath } from "./nav";

describe("isActivePath", () => {
  it("dopasowuje stronę główną tylko dokładnie", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/lekcje", "/")).toBe(false);
  });

  it("dopasowuje podstrony sekcji", () => {
    expect(isActivePath("/lekcje/funkcje", "/lekcje")).toBe(true);
    expect(isActivePath("/lekcjex", "/lekcje")).toBe(false);
  });

  it("ma 8 pozycji menu o unikalnych ścieżkach", () => {
    expect(NAV_ITEMS).toHaveLength(8);
    expect(new Set(NAV_ITEMS.map((i) => i.href)).size).toBe(8);
  });
});
