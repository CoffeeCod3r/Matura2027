import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("przepuszcza ścieżki wewnętrzne", () => {
    expect(safeNextPath("/lekcje?x=1")).toBe("/lekcje?x=1");
  });
  it.each([
    null,
    undefined,
    "",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "lekcje",
  ])("odrzuca %s", (value) => {
    expect(safeNextPath(value)).toBe("/");
  });
});

describe("isPublicPath", () => {
  it("rozpoznaje strony publiczne", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/lekcje")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});
