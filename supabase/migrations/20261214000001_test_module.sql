-- Moduł testów: konfiguracja próby, zeszyt błędów, bucket na obrazki do zadań.

-- Konfiguracja próby (tryb nauki/egzaminu, filtry) — walidowana Zod po stronie aplikacji.
alter table public.attempts
  add column config jsonb not null default '{}'::jsonb;

-- ------------------------------------------------------------------ mistakes
-- Zeszyt błędów: zadania rozwiązane niepoprawnie (nie w pełni).
create table public.mistakes (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id          uuid not null references public.tasks (id) on delete cascade,
  times_missed     integer not null default 1 check (times_missed > 0),
  first_missed_at  timestamptz not null default now(),
  last_missed_at   timestamptz not null default now(),
  last_answer_id   uuid references public.answers (id) on delete set null,
  resolved         boolean not null default false,
  resolved_at      timestamptz,
  note             text,
  unique (user_id, task_id)
);

create index mistakes_user_open_idx on public.mistakes (user_id, resolved, last_missed_at desc);

alter table public.mistakes enable row level security;

create policy "mistakes_owner_all" on public.mistakes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.mistakes from anon;

-- Zapisuje błąd; ponowne wywołanie dla TEJ SAMEJ odpowiedzi nie zwiększa licznika.
create function public.record_mistake(p_task_id uuid, p_answer_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.mistakes (task_id, last_answer_id)
  values (p_task_id, p_answer_id)
  on conflict (user_id, task_id) do update
    set times_missed   = public.mistakes.times_missed + 1,
        last_missed_at = now(),
        last_answer_id = excluded.last_answer_id,
        resolved       = false,
        resolved_at    = null
    where public.mistakes.last_answer_id is distinct from excluded.last_answer_id;
$$;

-- Poprawna odpowiedź zamyka wpis w zeszycie błędów.
create function public.resolve_mistake(p_task_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.mistakes
     set resolved = true, resolved_at = now()
   where task_id = p_task_id and user_id = (select auth.uid()) and not resolved;
$$;

revoke execute on function public.record_mistake(uuid, uuid) from public, anon;
revoke execute on function public.resolve_mistake(uuid) from public, anon;
grant execute on function public.record_mistake(uuid, uuid) to authenticated;
grant execute on function public.resolve_mistake(uuid) to authenticated;

-- ------------------------------------------------------------------- storage
-- Publiczny bucket na obrazki do zadań; zapis tylko service role (import).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-assets', 'task-assets', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
)
on conflict (id) do nothing;
