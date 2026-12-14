import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { collectDescendantIds } from "@/lib/curriculum/tree";
import {
  buildDeckTree,
  flattenDecks,
  sumCounts,
  type DeckCounts,
  type DeckNode,
} from "./decks";
import { CardDataSchema, CardKindSchema, type CardData, type CardKind } from "./schemas";
import type { StoredState } from "./fsrs";

type Db = SupabaseClient<Database>;

/** Dzienny limit nowych fiszek. */
export const DAILY_NEW_LIMIT = 20;

export type DeckSubject = {
  id: string;
  slug: string;
  name: string;
  level: string;
  decks: DeckNode[];
  counts: DeckCounts;
};

/** Talie pogrupowane po przedmiocie (dział = talia) z licznikami: razem / nowe / do powtórki. */
export async function getDeckOverview(db: Db): Promise<DeckSubject[]> {
  const [subjects, topics, stats] = await Promise.all([
    db.from("subjects").select("id, slug, name, level").order("position"),
    db
      .from("topics")
      .select("id, subject_id, parent_id, cke_code, title, position")
      .limit(5000),
    db.rpc("deck_stats"),
  ]);
  for (const r of [subjects, topics, stats])
    if (r.error) throw new Error(r.error.message);

  const statRows = (stats.data ?? []).map((s) => ({
    topic_id: s.topic_id,
    total: Number(s.total),
    new_count: Number(s.new_count),
    due_count: Number(s.due_count),
  }));

  return (subjects.data ?? []).map((s) => {
    const own = (topics.data ?? []).filter((t) => t.subject_id === s.id);
    const decks = buildDeckTree(own, statRows);
    return { ...s, decks, counts: sumCounts(decks) };
  });
}

export type QueueCard = {
  id: string;
  kind: CardKind;
  front: string;
  back: string;
  data: CardData;
  isNew: boolean;
  /** stan FSRS (null dla nowej fiszki) */
  state: StoredState | null;
};

/** Zakres nauki: cały przedmiot (subjectId), dział z poddziałami (topicId) albo wszystko. */
export type QueueScope = { topicId?: string; subjectId?: string };

export async function resolveScopeTopicIds(
  db: Db,
  scope: QueueScope,
): Promise<string[] | null> {
  if (!scope.topicId && !scope.subjectId) return null;
  if (scope.topicId) {
    const { data: topic } = await db
      .from("topics")
      .select("subject_id")
      .eq("id", scope.topicId)
      .maybeSingle();
    if (!topic) return [];
    const { data } = await db
      .from("topics")
      .select("id, parent_id")
      .eq("subject_id", topic.subject_id)
      .limit(5000);
    return collectDescendantIds(scope.topicId, data ?? []);
  }
  const { data } = await db
    .from("topics")
    .select("id")
    .eq("subject_id", scope.subjectId!)
    .limit(5000);
  return (data ?? []).map((t) => t.id);
}

/** Dzisiejsza kolejka: najpierw zaległe (wg terminu), potem nowe — do limitu dziennego. */
export async function getQueue(db: Db, scope: QueueScope): Promise<QueueCard[]> {
  const topicIds = await resolveScopeTopicIds(db, scope);
  if (topicIds && topicIds.length === 0) return [];
  const { data: left } = await db.rpc("new_cards_left_today", {
    p_limit: DAILY_NEW_LIMIT,
  });
  const { data, error } = await db.rpc("card_queue", {
    p_topic_ids: topicIds ?? undefined,
    p_new_limit: Number(left ?? DAILY_NEW_LIMIT),
  });
  if (error) throw new Error(error.message);

  return (data ?? []).flatMap((row): QueueCard[] => {
    const kind = CardKindSchema.safeParse(row.kind);
    if (!kind.success) return [];
    const extra = CardDataSchema.safeParse(row.data ?? {});
    return [
      {
        id: row.id,
        kind: kind.data,
        front: row.front,
        back: row.back,
        data: extra.success ? extra.data : {},
        isNew: row.is_new,
        state: row.is_new
          ? null
          : {
              due: row.due!,
              stability: row.stability,
              difficulty: row.difficulty,
              elapsed_days: row.elapsed_days,
              scheduled_days: row.scheduled_days,
              learning_steps: row.learning_steps,
              reps: row.reps,
              lapses: row.lapses,
              state: row.state,
              last_review: row.last_review,
            },
      },
    ];
  });
}

export type ReviewSummary = { cardsDue: number; cardsNew: number; mistakesDue: number };

/** Licznik „do powtórki dziś”: zaległe fiszki, nowe (w limicie) i błędy z terminem. */
export async function getReviewSummary(db: Db): Promise<ReviewSummary> {
  const { data, error } = await db.rpc("review_summary", {
    p_new_limit: DAILY_NEW_LIMIT,
  });
  if (error) throw new Error(error.message);
  const row = data?.[0];
  return {
    cardsDue: Number(row?.cards_due ?? 0),
    cardsNew: Number(row?.cards_new ?? 0),
    mistakesDue: Number(row?.mistakes_due ?? 0),
  };
}

export type TopicOption = { id: string; label: string; depth: number };
export type TopicOptionGroup = { subject: string; topics: TopicOption[] };

/** Wszystkie działy do wyboru talii (także jeszcze puste), pogrupowane po przedmiocie. */
export async function getTopicOptions(db: Db): Promise<TopicOptionGroup[]> {
  const [subjects, topics] = await Promise.all([
    db.from("subjects").select("id, name, level").order("position"),
    db
      .from("topics")
      .select("id, subject_id, parent_id, cke_code, title, position")
      .limit(5000),
  ]);
  for (const r of [subjects, topics]) if (r.error) throw new Error(r.error.message);
  return (subjects.data ?? []).map((s) => ({
    subject: `${s.name} ${s.level}`,
    topics: flattenDecks(
      buildDeckTree(
        (topics.data ?? []).filter((t) => t.subject_id === s.id),
        [],
        { keepEmpty: true },
      ),
    ).map((n) => ({
      id: n.topic.id,
      depth: n.depth,
      label: n.topic.cke_code ? `${n.topic.cke_code} ${n.topic.title}` : n.topic.title,
    })),
  }));
}
