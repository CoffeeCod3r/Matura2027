-- Maturator: Row Level Security
-- Treści: odczyt dla zalogowanych, zapis tylko service role (brak polityk zapisu).
-- Dane użytkownika: wyłącznie właściciel.

alter table public.subjects         enable row level security;
alter table public.topics           enable row level security;
alter table public.lessons          enable row level security;
alter table public.tasks            enable row level security;
alter table public.exam_sheets      enable row level security;
alter table public.exam_sheet_tasks enable row level security;
alter table public.attempts         enable row level security;
alter table public.answers          enable row level security;
alter table public.cards            enable row level security;
alter table public.card_reviews     enable row level security;

-- ---- treści
create policy "subjects_select_authenticated" on public.subjects
  for select to authenticated using (true);
create policy "topics_select_authenticated" on public.topics
  for select to authenticated using (true);
create policy "lessons_select_authenticated" on public.lessons
  for select to authenticated using (published);
create policy "tasks_select_authenticated" on public.tasks
  for select to authenticated using (published);
create policy "exam_sheets_select_authenticated" on public.exam_sheets
  for select to authenticated using (published);
create policy "exam_sheet_tasks_select_authenticated" on public.exam_sheet_tasks
  for select to authenticated using (true);

-- ---- attempts
create policy "attempts_owner_all" on public.attempts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---- answers (własność przez attempt)
create policy "answers_owner_all" on public.answers
  for all to authenticated
  using (exists (
    select 1 from public.attempts a
    where a.id = answers.attempt_id and a.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.attempts a
    where a.id = answers.attempt_id and a.user_id = (select auth.uid())
  ));

-- ---- cards: wbudowane (user_id null) widoczne dla wszystkich zalogowanych,
-- własne tylko dla właściciela.
create policy "cards_select" on public.cards
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "cards_insert_own" on public.cards
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cards_update_own" on public.cards
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "cards_delete_own" on public.cards
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---- card_reviews: właściciel, i tylko do fiszek, które widzi
create policy "card_reviews_owner_all" on public.card_reviews
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.cards c where c.id = card_reviews.card_id)
  );

-- anon nie ma dostępu do niczego
revoke all on all tables in schema public from anon;
