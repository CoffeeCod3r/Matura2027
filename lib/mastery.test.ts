import { describe, expect, it } from "vitest";
import { masteryLevel } from "./mastery";

describe("masteryLevel", () => {
  it.each([
    [null, "none"],
    [undefined, "none"],
    [Number.NaN, "none"],
    [0, "low"],
    [49.9, "low"],
    [50, "medium"],
    [79.9, "medium"],
    [80, "high"],
    [100, "high"],
  ] as const)("%s → %s", (pct, level) => {
    expect(masteryLevel(pct)).toBe(level);
  });
});
