import { describe, expect, it } from "vitest";
import { buildTopicTree, collectDescendantIds, type TopicRecord } from "./tree";
import { pickRandom } from "../tests/pick";

const t = (
  id: string,
  parent: string | null,
  code: string,
  position = 0,
): TopicRecord => ({
  id,
  subject_id: "s",
  parent_id: parent,
  cke_code: code,
  title: `T${code}`,
  position,
  needs_verification: false,
});

const topics = [
  t("b", "a", "1.2", 1),
  t("a", null, "1"),
  t("c", "a", "1.1", 0),
  t("d", null, "2"),
];

describe("buildTopicTree", () => {
  const tree = buildTopicTree({
    topics,
    lessonsByTopic: new Map([["c", [{ slug: "lekcja-c", title: "C", position: 0 }]]]),
    ownCounts: new Map([
      ["a", { lessons: 0, tasks: 1 }],
      ["b", { lessons: 0, tasks: 2 }],
      ["c", { lessons: 1, tasks: 3 }],
    ]),
    mastery: new Map([["a", 62.5]]),
  });

  it("buduje drzewo posortowane wg pozycji", () => {
    expect(tree.map((n) => n.id)).toEqual(["a", "d"]);
    expect(tree[0]!.children.map((n) => n.id)).toEqual(["c", "b"]);
  });

  it("sumuje liczniki w górę drzewa", () => {
    expect(tree[0]).toMatchObject({ lessonCount: 1, taskCount: 6 });
    expect(tree[1]).toMatchObject({ lessonCount: 0, taskCount: 0 });
  });

  it("dziedziczy pierwszą lekcję z poddziału i podaje opanowanie", () => {
    expect(tree[0]!.firstLesson?.slug).toBe("lekcja-c");
    expect(tree[0]!.mastery).toBe(62.5);
    expect(tree[1]!.mastery).toBeNull();
  });
});

describe("collectDescendantIds", () => {
  it("zwraca dział i potomków", () => {
    expect(collectDescendantIds("a", topics).sort()).toEqual(["a", "b", "c"]);
    expect(collectDescendantIds("d", topics)).toEqual(["d"]);
  });
  it("nie zapętla się przy cyklu", () => {
    const cyc = [
      { id: "x", parent_id: "y" },
      { id: "y", parent_id: "x" },
    ];
    expect(collectDescendantIds("x", cyc).sort()).toEqual(["x", "y"]);
  });
});

describe("pickRandom", () => {
  it("zwraca n różnych elementów bez modyfikacji wejścia", () => {
    const input = [1, 2, 3, 4, 5, 6, 7];
    const out = pickRandom(input, 5);
    expect(out).toHaveLength(5);
    expect(new Set(out).size).toBe(5);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("zwraca wszystko, gdy jest mniej niż n", () => {
    expect(pickRandom([1, 2], 5).sort()).toEqual([1, 2]);
    expect(pickRandom([], 5)).toEqual([]);
  });
});
