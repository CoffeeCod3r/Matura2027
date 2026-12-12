/** Losuje do `n` różnych elementów (Fisher–Yates); nie modyfikuje wejścia. */
export function pickRandom<T>(
  items: readonly T[],
  n: number,
  rng: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, Math.max(0, n));
}

export const TOPIC_TEST_SIZE = 5;
