export type TopicRecord = {
  id: string;
  subject_id: string;
  parent_id: string | null;
  cke_code: string | null;
  title: string;
  position: number;
  needs_verification: boolean;
};

export type LessonRef = { slug: string; title: string; position: number };

export type TopicNode = TopicRecord & {
  children: TopicNode[];
  /** liczniki łącznie z poddziałami */
  lessonCount: number;
  taskCount: number;
  /** pierwsza lekcja własna lub z poddziału (cel kliknięcia) */
  firstLesson: LessonRef | null;
  /** opanowanie 0–100 z widoku topic_mastery (obejmuje poddziały) lub null */
  mastery: number | null;
};

export type TreeInput = {
  topics: readonly TopicRecord[];
  lessonsByTopic: ReadonlyMap<string, readonly LessonRef[]>;
  /** liczniki WŁASNE działu (bez poddziałów) */
  ownCounts: ReadonlyMap<string, { lessons: number; tasks: number }>;
  mastery: ReadonlyMap<string, number>;
};

const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, "pl", { numeric: true });

function byOrder(a: TopicRecord, b: TopicRecord): number {
  return a.position - b.position || naturalCompare(a.cke_code ?? "", b.cke_code ?? "");
}

/** Buduje lasy drzew (po jednym korzeniu na dział główny) z sumowaniem liczników w górę. */
export function buildTopicTree(input: TreeInput): TopicNode[] {
  const nodes = new Map<string, TopicNode>();
  for (const t of input.topics) {
    nodes.set(t.id, {
      ...t,
      children: [],
      lessonCount: 0,
      taskCount: 0,
      firstLesson: null,
      mastery: input.mastery.get(t.id) ?? null,
    });
  }

  const roots: TopicNode[] = [];
  for (const t of [...input.topics].sort(byOrder)) {
    const node = nodes.get(t.id)!;
    const parent = t.parent_id ? nodes.get(t.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }

  const fill = (node: TopicNode): void => {
    const own = input.ownCounts.get(node.id) ?? { lessons: 0, tasks: 0 };
    const ownLessons = [...(input.lessonsByTopic.get(node.id) ?? [])].sort(
      (a, b) => a.position - b.position || naturalCompare(a.title, b.title),
    );
    node.lessonCount = own.lessons;
    node.taskCount = own.tasks;
    node.firstLesson = ownLessons[0] ?? null;
    for (const child of node.children) {
      fill(child);
      node.lessonCount += child.lessonCount;
      node.taskCount += child.taskCount;
      node.firstLesson ??= child.firstLesson;
    }
  };
  roots.forEach(fill);
  return roots;
}

/** Id działu i wszystkich jego potomków (odporne na cykle). */
export function collectDescendantIds(
  rootId: string,
  topics: readonly Pick<TopicRecord, "id" | "parent_id">[],
): string[] {
  const childrenOf = new Map<string, string[]>();
  for (const t of topics) {
    if (t.parent_id)
      childrenOf.set(t.parent_id, [...(childrenOf.get(t.parent_id) ?? []), t.id]);
  }
  const seen = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(childrenOf.get(id) ?? []));
  }
  return [...seen];
}

export type SelectOption = {
  id: string;
  label: string;
  depth: number;
  taskCount: number;
  mastery: number | null;
};

/** Płaska lista działów do wyboru (w kolejności drzewa); pomija działy bez zadań. */
export function flattenForSelect(roots: readonly TopicNode[], depth = 0): SelectOption[] {
  return roots.flatMap((node) => [
    ...(node.taskCount > 0
      ? [
          {
            id: node.id,
            label: node.cke_code ? `${node.cke_code} ${node.title}` : node.title,
            depth,
            taskCount: node.taskCount,
            mastery: node.mastery,
          },
        ]
      : []),
    ...flattenForSelect(node.children, depth + 1),
  ]);
}
