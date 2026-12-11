-- Maturator: dane użytkownika (attempts, answers, cards, card_reviews)

-- ---------------------------------------------------------------- attempts
create table public.attempts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode           public.attempt_mode not null,
  subject_id     uuid not null references public.subjects (id) on delete restrict,
  topic_id       uuid references public.topics (id) on delete set null,
  exam_sheet_id  uuid references public.exam_sheets (id) on delete set null,
  started_at     timestamptz not null default now(),
  deadline_at    timestamptz,             -- koniec czasu (dla trybu exam)
  submitted_at   timestamptz,
  score          numeric(7, 2) check (score >= 0),
  max_score      numeric(7, 2) check (max_score >= 0),
  created_at     timestamptz not null default now(),
  check (deadline_at is null or deadline_at >= started_at),
  check (submitted_at is null or submitted_at >= started_at),
  check (score is null or max_score is null or score <= max_score),
  check (mode <> 'exam' or deadline_at is not null),
  check (mode <> 'topic_test' or topic_id is not null)
);

create index attempts_user_started_idx on public.attempts (user_id, started_at desc);
create index attempts_subject_idx on public.attempts (subject_id);

-- ----------------------------------------------------------------- answers
create table public.answers (
  id            uuid primary key default gen_random_uuid(),
  attempt_id    uuid not null references public.attempts (id) on delete cascade,
  task_id       uuid not null references public.tasks (id) on delete restrict,
  response      jsonb not null,           -- kształt zależy od tasks.type: lib/schemas
  points        numeric(6, 2) check (points >= 0),   -- NULL = jeszcze nieocenione
  graded_by     public.graded_by,
  ai_feedback   text,
  time_spent_s  integer not null default 0 check (time_spent_s >= 0),
  answered_at   timestamptz not null default now(),
  unique (attempt_id, task_id),
  check (points is null or graded_by is not null)
);

create index answers_task_idx on public.answers (task_id);
create index answers_attempt_idx on public.answers (attempt_id);
create index answers_answered_at_idx on public.answers (answered_at desc);

-- ------------------------------------------------------------------- cards
-- user_id IS NULL = fiszka wbudowana (treść wspólna); inaczej fiszka własna użytkownika.
create table public.cards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete cascade default null,
  topic_id    uuid not null references public.topics (id) on delete cascade,
  front       text not null,              -- markdown + KaTeX
  back        text not null,
  source      public.task_source not null default 'own',
  source_ref  text,
  created_at  timestamptz not null default now()
);

create index cards_topic_idx on public.cards (topic_id);
create index cards_user_idx on public.cards (user_id);

-- walidacja własności fiszki przez RLS; wbudowane tworzy service role.

-- ------------------------------------------------------------ card_reviews
-- Każdy wiersz to jedna powtórka i stan harmonogramu (SM-2) PO niej.
create table public.card_reviews (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id        uuid not null references public.cards (id) on delete cascade,
  reviewed_at    timestamptz not null default now(),
  rating         smallint not null check (rating between 1 and 4),  -- 1 nie pamiętam … 4 łatwe
  interval_days  integer not null check (interval_days >= 0),
  ease_factor    numeric(4, 2) not null default 2.5 check (ease_factor >= 1.3),
  repetitions    integer not null default 0 check (repetitions >= 0),
  due_at         timestamptz not null
);

create index card_reviews_user_due_idx on public.card_reviews (user_id, due_at);
create index card_reviews_user_card_idx on public.card_reviews (user_id, card_id, reviewed_at desc);
