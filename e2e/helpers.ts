import { loadEnvConfig } from "@next/env";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

loadEnvConfig(process.cwd());

export function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error(
      "Brak NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY w .env.local",
    );
  return createClient(url, key, { auth: { persistSession: false } });
}

export type TestUser = { id: string; email: string };

/** Tworzy użytkownika testowego (lokalny Supabase) — usuń go w afterAll przez deleteUser. */
export async function createUser(): Promise<TestUser> {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
  return { id: data.user.id, email };
}

export async function deleteUser(user: TestUser): Promise<void> {
  await admin().auth.admin.deleteUser(user.id);
}

/** Loguje przez jednorazowy link (bez poczty): generate_link → /auth/callback. */
export async function login(
  page: Page,
  user: TestUser,
  next = "/egzaminy",
): Promise<void> {
  const { data, error } = await admin().auth.admin.generateLink({
    type: "magiclink",
    email: user.email,
  });
  if (error || !data.properties?.hashed_token)
    throw new Error(`generateLink: ${error?.message}`);
  await page.goto(
    `/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink&next=${encodeURIComponent(next)}`,
  );
}

/** Krótki arkusz testowy z trzech zadań z działu „Funkcja liniowa”. Zwraca id arkusza. */
export async function createSheet(durationMin: number): Promise<string> {
  const db = admin();
  const { data: subject } = await db
    .from("subjects")
    .select("id")
    .eq("slug", "matematyka-pp")
    .single();
  const { data: tasks } = await db
    .from("tasks")
    .select("id, external_id")
    .in("external_id", [
      "mat-pp-fliniowa-001",
      "mat-pp-fliniowa-002",
      "mat-pp-fliniowa-003",
    ]);
  if (!subject || !tasks || tasks.length !== 3) {
    throw new Error("Brak zadań matematyka-pp w bazie — uruchom npm run db:import");
  }
  const { data: sheet, error } = await db
    .from("exam_sheets")
    .insert({
      slug: `e2e-${randomUUID().slice(0, 8)}`,
      subject_id: subject.id,
      title: `E2E arkusz ${randomUUID().slice(0, 6)}`,
      year: 2099,
      duration_min: durationMin,
      source: "own",
      aids: ["kalkulator-prosty"],
    })
    .select("id")
    .single();
  if (error || !sheet) throw new Error(`createSheet: ${error?.message}`);
  const ordered = [
    "mat-pp-fliniowa-001",
    "mat-pp-fliniowa-002",
    "mat-pp-fliniowa-003",
  ].map((ext, i) => ({
    sheet_id: sheet.id,
    task_id: tasks.find((t) => t.external_id === ext)!.id,
    position: i + 1,
  }));
  const ins = await db.from("exam_sheet_tasks").insert(ordered);
  if (ins.error) throw new Error(`createSheet tasks: ${ins.error.message}`);
  return sheet.id;
}

export async function deleteSheet(sheetId: string): Promise<void> {
  const db = admin();
  await db.from("attempts").delete().eq("exam_sheet_id", sheetId);
  await db.from("exam_sheets").delete().eq("id", sheetId);
}

/** Ustawia deadline_at (np. „czas minie za 4 s”) bezpośrednio w bazie — symuluje upływ czasu. */
export async function setDeadline(
  attemptId: string,
  secondsFromNow: number,
): Promise<void> {
  const deadline = new Date(Date.now() + secondsFromNow * 1000).toISOString();
  // constraint: deadline_at >= started_at — przy terminie w przeszłości cofamy też start
  const patch: { deadline_at: string; started_at?: string } = { deadline_at: deadline };
  if (secondsFromNow <= 0)
    patch.started_at = new Date(
      Date.now() + secondsFromNow * 1000 - 30 * 60_000,
    ).toISOString();
  const { error } = await admin().from("attempts").update(patch).eq("id", attemptId);
  if (error) throw new Error(`setDeadline: ${error.message}`);
}

export async function attemptById(id: string) {
  const { data } = await admin()
    .from("attempts")
    .select("id, started_at, deadline_at, submitted_at, score, max_score")
    .eq("id", id)
    .single();
  if (!data) throw new Error("Brak podejścia");
  return data;
}

export async function attemptFor(userId: string, sheetId: string) {
  const { data } = await admin()
    .from("attempts")
    .select("id, started_at, deadline_at, submitted_at, score, max_score")
    .eq("user_id", userId)
    .eq("exam_sheet_id", sheetId)
    .order("started_at", { ascending: false })
    .limit(1)
    .single();
  if (!data) throw new Error("Brak podejścia");
  return data;
}
