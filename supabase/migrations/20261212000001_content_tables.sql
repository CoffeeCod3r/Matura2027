-- Maturator: treści (subjects, topics, lessons, tasks, exam_sheets, exam_sheet_tasks)
-- Zapis treści wyłącznie przez service role (seed); odczyt dla zalogowanych — patrz migracja RLS.

create type public.task_type as enum (
  'closed_single', 'closed_multi', 'true_false', 'matching',
  'open_short', 'open_long', 'essay', 'code', 'sql'
);

create type public.task_source as enum ('cke', 'ai', 'own');

create type public.attempt_mode as enum ('topic_test', 'exam');

create type public.graded_by as enum ('auto', 'self', 'ai');

-- ---------------------------------------------------------------- subjects
create table public.subjects (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name             text not null,
  level            text not null check (level in ('PP', 'PR')),
  exam_duration_min integer not null check (exam_duration_min > 0),
  exam_date        date,
  position         integer not null default 0,
  created_at       timestamptz not null default now()
);

-- ------------------------------------------------------------------ topics
create table public.topics (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  parent_id   uuid references public.topics (id) on delete cascade,
  cke_code    text,                       -- np. "II.3.4" z podstawy programowej / wymagań CKE
  title       text not null,
  description text,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id),
  unique (subject_id, cke_code)           -- NULL-e nie kolidują
);

create index topics_subject_idx on public.topics (subject_id);
create index topics_parent_idx on public.topics (parent_id);

-- Dział i jego rodzic muszą należeć do tego samego przedmiotu.
create function public.topics_check_parent_subject()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null
     and (select t.subject_id from public.topics t where t.id = new.parent_id)
         is distinct from new.subject_id then
    raise exception 'topics.parent_id musi wskazywać dział tego samego przedmiotu';
  end if;
  return new;
end;
$$;

create trigger topics_check_parent_subject
  before insert or update of parent_id, subject_id on public.topics
  for each row execute function public.topics_check_parent_subject();

-- ----------------------------------------------------------------- lessons
-- Treść lekcji leży w /content/lessons (MDX); tabela trzyma metadane i ścieżkę.
create table public.lessons (
  id            uuid primary key default gen_random_uuid(),
  topic_id      uuid not null references public.topics (id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title         text not null,
  content_path  text not null,            -- np. "matematyka-pp/funkcje/liniowa.mdx"
  est_minutes   integer check (est_minutes > 0),
  position      integer not null default 0,
  published     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index lessons_topic_idx on public.lessons (topic_id);

-- ------------------------------------------------------------------- tasks
create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  external_id text unique,                -- stabilny id z content/tasks/*.json (idempotentny seed)
  topic_id    uuid not null references public.topics (id) on delete restrict,
  type        public.task_type not null,
  content     jsonb not null,             -- kształt zależy od type: lib/schemas
  answer_key  jsonb not null,             -- kształt zależy od type: lib/schemas
  max_points  numeric(6, 2) not null default 1 check (max_points > 0),
  difficulty  smallint check (difficulty between 1 and 5),
  explanation text,                       -- omówienie rozwiązania (markdown + KaTeX)
  source      public.task_source not null default 'own',
  source_ref  text,                       -- np. "CKE maj 2024, zad. 7"
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (jsonb_typeof(content) = 'object'),
  check (jsonb_typeof(answer_key) in ('object', 'array'))
);

create index tasks_topic_idx on public.tasks (topic_id);
create index tasks_type_idx on public.tasks (type);

-- ------------------------------------------------------------- exam_sheets
create table public.exam_sheets (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects (id) on delete cascade,
  title         text not null,            -- np. "Matura maj 2024 — formuła 2023"
  year          integer check (year between 2000 and 2100),
  session       text,                     -- np. "maj", "czerwiec", "próbna"
  duration_min  integer not null check (duration_min > 0),
  source        public.task_source not null default 'cke',
  source_ref    text,
  published     boolean not null default true,
  created_at    timestamptz not null default now()
);

create index exam_sheets_subject_idx on public.exam_sheets (subject_id);

create table public.exam_sheet_tasks (
  sheet_id   uuid not null references public.exam_sheets (id) on delete cascade,
  task_id    uuid not null references public.tasks (id) on delete restrict,
  position   integer not null check (position > 0),
  primary key (sheet_id, task_id),
  unique (sheet_id, position)
);

create index exam_sheet_tasks_task_idx on public.exam_sheet_tasks (task_id);

-- updated_at
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger lessons_set_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();
create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
