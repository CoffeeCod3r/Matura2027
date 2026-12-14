"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { reviewCard, RatingSchema, type StoredState } from "./fsrs";
import { parseCardImport, type ImportError } from "./import";
import { buildSides, CardFieldsSchema, CardKindSchema } from "./schemas";

export type ReviewActionResult =
  { ok: true; state: StoredState } | { ok: false; error: string };

const ReviewInputSchema = z.object({ cardId: z.uuid(), rating: RatingSchema });

/** Zapisuje ocenę fiszki: liczy FSRS, aktualizuje `card_states` i dopisuje wpis do `card_reviews`. */
export async function reviewCardAction(input: unknown): Promise<ReviewActionResult> {
  const parsed = ReviewInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Niepoprawne dane oceny." };
  const { cardId, rating } = parsed.data;

  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sesja wygasła — zaloguj się ponownie." };
  const userId = auth.user.id;

  const [{ data: card }, { data: stored }] = await Promise.all([
    db.from("cards").select("id").eq("id", cardId).maybeSingle(),
    db
      .from("card_states")
      .select(
        "due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review",
      )
      .eq("card_id", cardId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (!card) return { ok: false, error: "Nie znaleziono fiszki." };

  const now = new Date();
  const result = reviewCard(stored, rating, now);

  const { error: stateError } = await db
    .from("card_states")
    .upsert(
      { user_id: userId, card_id: cardId, ...result.next },
      { onConflict: "user_id,card_id" },
    );
  if (stateError) return { ok: false, error: "Nie udało się zapisać oceny." };

  const { error: logError } = await db.from("card_reviews").insert({
    user_id: userId,
    card_id: cardId,
    reviewed_at: now.toISOString(),
    rating,
    interval_days: result.scheduledDays,
    repetitions: result.next.reps,
    due_at: result.next.due,
    state_before: result.stateBefore,
    stability: result.next.stability,
    difficulty: result.next.difficulty,
  });
  if (logError) return { ok: false, error: "Nie udało się zapisać historii powtórki." };

  return { ok: true, state: result.next };
}

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: ImportError[];
};

const list = (value: FormDataEntryValue | null): string[] =>
  String(value ?? "")
    .split(/\r?\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);

const text = (value: FormDataEntryValue | null): string | undefined => {
  const s = String(value ?? "").trim();
  return s ? s : undefined;
};

/** Dodaje własną fiszkę (wszystkie cztery typy). */
export async function createCardAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const topicId = z.uuid().safeParse(formData.get("topicId"));
  if (!topicId.success) return { message: "Wybierz dział (talię)." };
  const kind = CardKindSchema.safeParse(formData.get("kind"));
  if (!kind.success) return { message: "Wybierz typ fiszki." };

  const candidate: Record<string, unknown> = {
    kind: kind.data,
    front: text(formData.get("front")),
    back: text(formData.get("back")),
  };
  if (kind.data === "formula") candidate.note = text(formData.get("note"));
  if (kind.data === "vocab") {
    candidate.example = text(formData.get("example"));
    candidate.partOfSpeech = text(formData.get("partOfSpeech"));
  }
  if (kind.data === "reading") {
    candidate.author = text(formData.get("author"));
    candidate.epoch = text(formData.get("epoch"));
    candidate.problems = list(formData.get("problems"));
    candidate.motifs = list(formData.get("motifs"));
  }
  const fields = CardFieldsSchema.safeParse(candidate);
  if (!fields.success) {
    const issue = fields.error.issues[0];
    return {
      message: `Popraw formularz (${issue?.path.join(".") ?? "pole"}): ${issue?.message ?? "błąd"}.`,
    };
  }

  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { message: "Sesja wygasła — zaloguj się ponownie." };
  const sides = buildSides(fields.data);
  const { error } = await db.from("cards").insert({
    user_id: auth.user.id,
    topic_id: topicId.data,
    kind: sides.kind,
    front: sides.front,
    back: sides.back,
    data: sides.data,
  });
  if (error) return { message: "Nie udało się zapisać fiszki." };

  revalidatePath("/fiszki");
  return { ok: true, message: "Dodano fiszkę." };
}

const MAX_FILE_BYTES = 1_000_000;

/** Import własnych fiszek z CSV/JSON (plik albo wklejony tekst); idempotentny dla wierszy z `id`. */
export async function importCardsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const defaultTopic = z.uuid().safeParse(formData.get("topicId"));
  const file = formData.get("file");
  let content = "";
  let name = "";
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return { message: "Plik jest za duży (max 1 MB)." };
    content = await file.text();
    name = file.name.toLowerCase();
  } else content = String(formData.get("text") ?? "");
  if (!content.trim()) return { message: "Wybierz plik albo wklej fiszki." };

  const format =
    name.endsWith(".json") || (!name && /^\s*[[{]/.test(content)) ? "json" : "csv";
  const { rows, errors } = parseCardImport(content, format);
  if (rows.length === 0) {
    return { message: "Nie zaimportowano żadnej fiszki.", errors };
  }

  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { message: "Sesja wygasła — zaloguj się ponownie." };
  const userId = auth.user.id;

  const [{ data: subjects }, { data: topics }] = await Promise.all([
    db.from("subjects").select("id, slug"),
    db.from("topics").select("id, subject_id, cke_code").limit(5000),
  ]);
  const slugById = new Map((subjects ?? []).map((s) => [s.id, s.slug]));
  const topicByRef = new Map<string, string>(
    (topics ?? []).flatMap((t) =>
      t.cke_code && slugById.has(t.subject_id)
        ? [[`${slugById.get(t.subject_id)}/${t.cke_code}`, t.id] as [string, string]]
        : [],
    ),
  );

  const resolved: {
    topicId: string;
    externalId?: string;
    sides: ReturnType<typeof buildSides>;
  }[] = [];
  const problems = [...errors];
  rows.forEach((row, i) => {
    const topicId = row.topic
      ? topicByRef.get(row.topic)
      : defaultTopic.success
        ? defaultTopic.data
        : undefined;
    if (!topicId) {
      problems.push({
        line: i + 1,
        message: row.topic
          ? `nieznany dział „${row.topic}”`
          : "brak działu — wybierz talię w formularzu",
      });
      return;
    }
    resolved.push({ topicId, externalId: row.externalId, sides: buildSides(row.fields) });
  });

  const withIds = resolved
    .map((r) => r.externalId)
    .filter((id): id is string => Boolean(id));
  const existing = new Map<string, string>();
  if (withIds.length) {
    const { data } = await db
      .from("cards")
      .select("id, external_id")
      .eq("user_id", userId)
      .in("external_id", withIds);
    for (const c of data ?? []) if (c.external_id) existing.set(c.external_id, c.id);
  }

  let added = 0;
  let updated = 0;
  const inserts = [];
  for (const r of resolved) {
    const row = {
      topic_id: r.topicId,
      kind: r.sides.kind,
      front: r.sides.front,
      back: r.sides.back,
      data: r.sides.data,
    };
    const existingId = r.externalId ? existing.get(r.externalId) : undefined;
    if (existingId) {
      const { error } = await db.from("cards").update(row).eq("id", existingId);
      if (error)
        problems.push({ line: 0, message: `nie zapisano fiszki „${r.sides.front}”` });
      else updated += 1;
    } else {
      inserts.push({ ...row, user_id: userId, external_id: r.externalId ?? null });
    }
  }
  for (let i = 0; i < inserts.length; i += 200) {
    const chunk = inserts.slice(i, i + 200);
    const { error } = await db.from("cards").insert(chunk);
    if (error) problems.push({ line: 0, message: "nie zapisano części fiszek" });
    else added += chunk.length;
  }

  revalidatePath("/fiszki");
  return {
    ok: added + updated > 0,
    message: `Dodano ${added}, zaktualizowano ${updated}${problems.length ? `, pominięto ${problems.length}` : ""}.`,
    errors: problems,
  };
}

/** Usuwa własną fiszkę (RLS i tak pozwala tylko na własne). */
export async function deleteCardAction(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("cardId"));
  if (!id.success) return;
  const db = await createClient();
  await db.from("cards").delete().eq("id", id.data);
  revalidatePath("/fiszki");
}
