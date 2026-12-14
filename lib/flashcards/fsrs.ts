import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type Grade,
  type RecordLogItem,
} from "ts-fsrs";
import { z } from "zod";

/** Oceny pokazywane użytkownikowi: 1 Again, 2 Hard, 3 Good, 4 Easy (jak w kolumnie card_reviews.rating). */
export const RATINGS = [
  { value: 1, label: "Znowu", english: "Again", key: "1" },
  { value: 2, label: "Trudne", english: "Hard", key: "2" },
  { value: 3, label: "Dobrze", english: "Good", key: "3" },
  { value: 4, label: "Łatwe", english: "Easy", key: "4" },
] as const;

export const RatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type RatingValue = z.infer<typeof RatingSchema>;

/** Stan harmonogramu w kształcie wiersza `card_states` (daty jako ISO). */
export type StoredState = {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
};

// domyślne parametry FSRS-5 (retencja 90%), fuzz wyłączony — wynik deterministyczny i testowalny
const scheduler = fsrs({ enable_fuzz: false });

export function toCard(stored: StoredState | null, now: Date): Card {
  if (!stored) return createEmptyCard(now);
  return {
    due: new Date(stored.due),
    stability: stored.stability,
    difficulty: stored.difficulty,
    elapsed_days: stored.elapsed_days,
    scheduled_days: stored.scheduled_days,
    learning_steps: stored.learning_steps,
    reps: stored.reps,
    lapses: stored.lapses,
    state: stored.state as State,
    last_review: stored.last_review ? new Date(stored.last_review) : undefined,
  };
}

export function fromCard(card: Card): StoredState {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export type ReviewResult = {
  next: StoredState;
  stateBefore: number;
  scheduledDays: number;
};

/** Stosuje ocenę do stanu fiszki (null = fiszka nowa) i zwraca nowy stan. */
export function reviewCard(
  stored: StoredState | null,
  rating: RatingValue,
  now: Date,
): ReviewResult {
  const card = toCard(stored, now);
  const item: RecordLogItem = scheduler.next(card, now, rating as Grade);
  return {
    next: fromCard(item.card),
    stateBefore: card.state,
    scheduledDays: item.card.scheduled_days,
  };
}

/** Podgląd terminów po każdej ocenie (do podpisów przycisków: „10 min”, „3 d”). */
export function previewIntervals(
  stored: StoredState | null,
  now: Date,
): Record<RatingValue, Date> {
  const card = toCard(stored, now);
  const preview = scheduler.repeat(card, now);
  return {
    1: preview[Rating.Again].card.due,
    2: preview[Rating.Hard].card.due,
    3: preview[Rating.Good].card.due,
    4: preview[Rating.Easy].card.due,
  };
}

/** Krótki opis odstępu: „10 min”, „3 godz.”, „5 d”, „2 mies.”. */
export function formatInterval(from: Date, to: Date): string {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} godz.`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} mies.`;
  return `${(days / 365).toFixed(1).replace(".", ",")} r.`;
}

/** Czy po tej ocenie fiszka wraca jeszcze w tej sesji (termin w ciągu 20 minut). */
export function dueSoon(next: StoredState, now: Date, windowMinutes = 20): boolean {
  return new Date(next.due).getTime() - now.getTime() <= windowMinutes * 60000;
}

export { State };
