-- Fiszki z algorytmem FSRS (ts-fsrs) i zeszyt błędów z powtórkami po 1, 3 i 7 dniach.

-- ------------------------------------------------------------------- cards
create type public.card_kind as enum ('basic', 'formula', 'vocab', 'reading');

alter table public.cards
  add column kind        public.card_kind not null default 'basic',
  add column data        jsonb not null default '{}'::jsonb,   -- pola typu (słówko: example…, lektura: author…) — walidowane Zod
  add column external_id text;                                   -- klucz importu (idempotentny)

create unique index cards_builtin_external_idx
  on public.cards (external_id) where user_id is null and external_id is not null;
create unique index cards_user_external_idx
  on public.cards (user_id, external_id) where user_id is not null and external_id is not null;

-- --------------------------------------------------------------- card_states
-- Bieżący stan harmonogramu FSRS fiszki dla użytkownika (brak wiersza = fiszka nowa).
create table public.card_states (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id         uuid not null references public.cards (id) on delete cascade,
  due             timestamptz not null,
  stability       real not null default 0,
  difficulty      real not null default 0,
  elapsed_days    integer not null default 0,
  scheduled_days  integer not null default 0,
  learning_steps  integer not null default 0,
  reps            integer not null default 0,
  lapses          integer not null default 0,
  state           smallint not null check (state between 0 and 3),   -- 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review     timestamptz,
  primary key (user_id, card_id)
);

create index card_states_user_due_idx on public.card_states (user_id, due);

alter table public.card_states enable row level security;

create policy "card_states_owner_all" on public.card_states
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.cards c where c.id = card_states.card_id)
  );

revoke all on public.card_states from anon;

-- ------------------------------------------------------------- card_reviews
-- Dziennik powtórek: obok starych kolumn (interval_days → scheduled_days, due_at → due) stan FSRS.
alter table public.card_reviews
  add column state_before smallint not null default 0 check (state_before between 0 and 3),
  add column stability    real,
  add column difficulty   real;

-- ----------------------------------------------------------------- mistakes
-- Powtórki błędów: drabina 1 → 3 → 7 dni, zamknięcie po 2 poprawnych z rzędu.
alter table public.mistakes
  add column step   smallint not null default 0 check (step between 0 and 2),  -- indeks w drabinie {1,3,7} dla NASTĘPNEGO powrotu
  add column streak smallint not null default 0 check (streak >= 0),            -- poprawne z rzędu
  add column due_at timestamptz not null default (now() + interval '1 day');

update public.mistakes set due_at = last_missed_at + interval '1 day';

create index mistakes_user_due_idx on public.mistakes (user_id, due_at) where not resolved;

-- Błąd: nowy wpis wraca za 1 dzień. Powtórny błąd w terminie powrotu przesuwa drabinę (3 dni, potem 7);
-- błąd poza terminem albo po zamknięciu wpisu zaczyna drabinę od nowa.
create or replace function public.record_mistake(p_task_id uuid, p_answer_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.mistakes (task_id, last_answer_id, step, streak, due_at)
  values (p_task_id, p_answer_id, 0, 0, now() + interval '1 day')
  on conflict (user_id, task_id) do update
    set times_missed   = public.mistakes.times_missed + 1,
        last_missed_at = now(),
        last_answer_id = excluded.last_answer_id,
        step = case
                 when not public.mistakes.resolved and public.mistakes.due_at <= now()
                   then least(public.mistakes.step + 1, 2)
                 else 0
               end,
        streak = 0,
        due_at = now() + (case
                   when not public.mistakes.resolved and public.mistakes.due_at <= now()
                     then (array[1, 3, 7])[least(public.mistakes.step + 1, 2) + 1]
                   else 1
                 end) * interval '1 day',
        resolved       = false,
        resolved_at    = null
    where public.mistakes.last_answer_id is distinct from excluded.last_answer_id;
$$;

-- Poprawna odpowiedź: liczy się tylko w terminie powrotu (wcześniejsza nie przyspiesza drabiny).
-- Druga poprawna z rzędu zamyka wpis.
create or replace function public.resolve_mistake(p_task_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.mistakes
     set streak      = streak + 1,
         resolved    = (streak + 1 >= 2),
         resolved_at = case when streak + 1 >= 2 then now() end,
         step        = least(step + 1, 2),
         due_at      = now() + (array[1, 3, 7])[least(step + 1, 2) + 1] * interval '1 day'
   where task_id = p_task_id
     and user_id = (select auth.uid())
     and not resolved
     and due_at <= now();
$$;

-- ---------------------------------------------------------- funkcje fiszek
-- Statystyki talii (dział = talia): ile fiszek łącznie, nowych i do powtórki.
create function public.deck_stats()
returns table (topic_id uuid, total bigint, new_count bigint, due_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.topic_id,
         count(*),
         count(*) filter (where s.card_id is null),
         count(*) filter (where s.card_id is not null and s.due <= now())
    from public.cards c
    left join public.card_states s
      on s.card_id = c.id and s.user_id = (select auth.uid())
   group by c.topic_id;
$$;

-- Ile nowych fiszek zostało na dziś (limit dzienny; „dziś” wg czasu Warszawy).
create function public.new_cards_left_today(p_limit integer default 20)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select greatest(0, p_limit - count(*))::integer
    from public.card_reviews r
   where r.user_id = (select auth.uid())
     and r.state_before = 0
     and r.reviewed_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
$$;

-- Dzisiejsza kolejka: najpierw zaległe (wg terminu), potem nowe do limitu.
create function public.card_queue(p_topic_ids uuid[] default null, p_new_limit integer default 20)
returns table (
  id uuid, topic_id uuid, kind public.card_kind, front text, back text, data jsonb,
  state smallint, due timestamptz, stability real, difficulty real, elapsed_days integer,
  scheduled_days integer, learning_steps integer, reps integer, lapses integer,
  last_review timestamptz, is_new boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  (select c.id, c.topic_id, c.kind, c.front, c.back, c.data,
          s.state, s.due, s.stability, s.difficulty, s.elapsed_days, s.scheduled_days,
          s.learning_steps, s.reps, s.lapses, s.last_review, false
     from public.card_states s
     join public.cards c on c.id = s.card_id
    where s.user_id = (select auth.uid())
      and s.due <= now()
      and (p_topic_ids is null or c.topic_id = any (p_topic_ids))
    order by s.due
    limit 200)
  union all
  (select c.id, c.topic_id, c.kind, c.front, c.back, c.data,
          0::smallint, null::timestamptz, 0::real, 0::real, 0, 0, 0, 0, 0, null::timestamptz, true
     from public.cards c
    where not exists (
            select 1 from public.card_states s
             where s.card_id = c.id and s.user_id = (select auth.uid()))
      and (p_topic_ids is null or c.topic_id = any (p_topic_ids))
    order by c.created_at, c.id
    limit greatest(p_new_limit, 0));
$$;

-- Licznik „do powtórki dziś” (dashboard): zaległe fiszki, nowe w ramach limitu i błędy z terminem.
create function public.review_summary(p_new_limit integer default 20)
returns table (cards_due integer, cards_new integer, mistakes_due integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.card_states s
      where s.user_id = (select auth.uid()) and s.due <= now())::integer,
    least(
      public.new_cards_left_today(p_new_limit),
      (select count(*) from public.cards c
        where not exists (
          select 1 from public.card_states s
           where s.card_id = c.id and s.user_id = (select auth.uid())))
    )::integer,
    (select count(*) from public.mistakes m
      where m.user_id = (select auth.uid()) and not m.resolved and m.due_at <= now())::integer;
$$;

revoke execute on function public.deck_stats() from public, anon;
revoke execute on function public.new_cards_left_today(integer) from public, anon;
revoke execute on function public.card_queue(uuid[], integer) from public, anon;
revoke execute on function public.review_summary(integer) from public, anon;
grant execute on function public.deck_stats() to authenticated;
grant execute on function public.new_cards_left_today(integer) to authenticated;
grant execute on function public.card_queue(uuid[], integer) to authenticated;
grant execute on function public.review_summary(integer) to authenticated;
