export type DeckTopic = {
  id: string;
  subject_id: string;
  parent_id: string | null;
  cke_code: string | null;
  title: string;
  position: number;
};
export type DeckStat = {
  topic_id: string;
  total: number;
  new_count: number;
  due_count: number;
};
export type DeckCounts = { total: number; new: number; due: number };

export type DeckNode = {
  topic: DeckTopic;
  depth: number;
  /** liczniki łącznie z poddziałami */
  counts: DeckCounts;
  children: DeckNode[];
};

const natural = (a: string, b: string) => a.localeCompare(b, "pl", { numeric: true });
const ZERO: DeckCounts = { total: 0, new: 0, due: 0 };

/**
 * Talia = dział (z poddziałami). Buduje las działów jednego przedmiotu z sumami z `deck_stats`;
 * gałęzie bez żadnych fiszek są pomijane (chyba że `keepEmpty`).
 */
export function buildDeckTree(
  topics: readonly DeckTopic[],
  stats: readonly DeckStat[],
  options: { keepEmpty?: boolean } = {},
): DeckNode[] {
  const own = new Map(
    stats.map((s) => [
      s.topic_id,
      { total: s.total, new: s.new_count, due: s.due_count },
    ]),
  );
  const nodes = new Map<string, DeckNode>();
  for (const topic of topics) {
    nodes.set(topic.id, {
      topic,
      depth: 0,
      counts: { ...(own.get(topic.id) ?? ZERO) },
      children: [],
    });
  }
  const roots: DeckNode[] = [];
  const ordered = [...topics].sort(
    (a, b) => a.position - b.position || natural(a.cke_code ?? "", b.cke_code ?? ""),
  );
  for (const topic of ordered) {
    const node = nodes.get(topic.id)!;
    const parent = topic.parent_id ? nodes.get(topic.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }

  const finish = (node: DeckNode, depth: number): DeckNode | null => {
    node.depth = depth;
    node.children = node.children
      .map((child) => finish(child, depth + 1))
      .filter((child): child is DeckNode => child !== null);
    for (const child of node.children) {
      node.counts.total += child.counts.total;
      node.counts.new += child.counts.new;
      node.counts.due += child.counts.due;
    }
    return node.counts.total > 0 || options.keepEmpty ? node : null;
  };
  return roots.map((root) => finish(root, 0)).filter((n): n is DeckNode => n !== null);
}

export function sumCounts(nodes: readonly DeckNode[]): DeckCounts {
  return nodes.reduce(
    (acc, n) => ({
      total: acc.total + n.counts.total,
      new: acc.new + n.counts.new,
      due: acc.due + n.counts.due,
    }),
    { ...ZERO },
  );
}

export function flattenDecks(nodes: readonly DeckNode[]): DeckNode[] {
  return nodes.flatMap((n) => [n, ...flattenDecks(n.children)]);
}
