import { z } from "zod";
import { pickRandom } from "./pick";

export const DifficultySchema = z.enum(["any", "easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const FeedbackModeSchema = z.enum(["learn", "exam"]);
export type FeedbackMode = z.infer<typeof FeedbackModeSchema>;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  any: "Dowolny",
  easy: "Łatwy (1–2)",
  medium: "Średni (3)",
  hard: "Trudny (4–5)",
};

export const MAX_TEST_SIZE = 30;

/** Konfiguracja testu (zapisywana w attempts.config). */
export const TestConfigSchema = z.object({
  feedback: FeedbackModeSchema.default("learn"),
  difficulty: DifficultySchema.default("any"),
  topicIds: z.array(z.uuid()).default([]),
  weak: z.boolean().default(false),
  count: z.number().int().min(1).max(MAX_TEST_SIZE).default(10),
});
export type TestConfig = z.infer<typeof TestConfigSchema>;

/** Odczyt attempts.config z bazy; brakujące pola dostają wartości domyślne. */
export function parseAttemptConfig(json: unknown): TestConfig {
  const parsed = TestConfigSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : TestConfigSchema.parse({});
}

const RANGES: Record<Exclude<Difficulty, "any">, [number, number]> = {
  easy: [1, 2],
  medium: [3, 3],
  hard: [4, 5],
};

/** Zadania bez oznaczonej trudności pasują tylko do „dowolny”. */
export function matchesDifficulty(
  difficulty: number | null,
  filter: Difficulty,
): boolean {
  if (filter === "any") return true;
  if (difficulty === null) return false;
  const [min, max] = RANGES[filter];
  return difficulty >= min && difficulty <= max;
}

/**
 * Wybiera zadania do testu: filtr trudności, najpierw jeszcze nierozwiązywane
 * przez użytkownika, potem (jeśli brakuje) te już widziane.
 */
export function selectTasks<T extends { id: string; difficulty: number | null }>(
  candidates: readonly T[],
  options: { count: number; difficulty: Difficulty },
  seen: ReadonlySet<string> = new Set(),
  rng: () => number = Math.random,
): T[] {
  const pool = candidates.filter((c) =>
    matchesDifficulty(c.difficulty, options.difficulty),
  );
  const unseen = pickRandom(
    pool.filter((c) => !seen.has(c.id)),
    options.count,
    rng,
  );
  if (unseen.length >= options.count) return unseen;
  const filler = pickRandom(
    pool.filter((c) => seen.has(c.id)),
    options.count - unseen.length,
    rng,
  );
  return [...unseen, ...filler];
}

export const WEAK_BELOW_PCT = 80;
export const WEAK_TOPIC_LIMIT = 5;

/** „Moje słabe działy”: najniższe opanowanie poniżej progu, tylko działy z zadaniami. */
export function pickWeakTopics(
  mastery: readonly { topic_id: string; mastery_pct: number }[],
  hasTasks: ReadonlySet<string>,
  limit = WEAK_TOPIC_LIMIT,
  below = WEAK_BELOW_PCT,
): string[] {
  return mastery
    .filter((m) => m.mastery_pct < below && hasTasks.has(m.topic_id))
    .sort((a, b) => a.mastery_pct - b.mastery_pct)
    .slice(0, limit)
    .map((m) => m.topic_id);
}
