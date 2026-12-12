-- Moduł egzaminu: metadane arkuszy, serwerowy timer (deadline_at liczony w bazie),
-- jedno aktywne podejście na arkusz, blokada zmiany odpowiedzi po czasie.

alter table public.exam_sheets
  add column slug          text unique check (slug ~ '^[a-z0-9-]+$'),
  add column instructions  text,
  add column aids          text[] not null default '{}',
  add column formula_sheet text;   -- ścieżka w buckecie task-assets (PDF lub obraz)

alter table public.exam_sheet_tasks
  add column part text;            -- np. "Część 1" — arkusze wieloczęściowe (polski PP)

-- bucket na obrazki dopuszcza też PDF (karta wzorów)
update storage.buckets
   set allowed_mime_types = array_append(allowed_mime_types, 'application/pdf')
 where id = 'task-assets' and not ('application/pdf' = any (allowed_mime_types));

-- Jedno niezakończone podejście egzaminacyjne na arkusz i użytkownika.
create unique index attempts_one_open_exam_idx
  on public.attempts (user_id, exam_sheet_id)
  where mode = 'exam' and submitted_at is null;

-- Czas serwera bazy — klient liczy offset względem niego.
create function public.server_time()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select now() $$;

-- Start (lub wznowienie) egzaminu. started_at i deadline_at ustawia baza,
-- więc odświeżenie, zamknięcie karty ani inne urządzenie nie resetują czasu.
create function public.start_exam(p_sheet_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_sheet   public.exam_sheets;
  v_id      uuid;
  v_tasks   uuid[];
  v_max     numeric;
begin
  select * into v_sheet from public.exam_sheets where id = p_sheet_id and published;
  if not found then
    raise exception 'exam sheet not found' using errcode = 'P0002';
  end if;

  select id into v_id from public.attempts
   where user_id = auth.uid() and exam_sheet_id = p_sheet_id
     and mode = 'exam' and submitted_at is null;
  if found then
    return v_id;
  end if;

  select array_agg(est.task_id order by est.position), coalesce(sum(t.max_points), 0)
    into v_tasks, v_max
    from public.exam_sheet_tasks est
    join public.tasks t on t.id = est.task_id
   where est.sheet_id = p_sheet_id;
  if v_tasks is null then
    raise exception 'exam sheet has no tasks' using errcode = 'P0002';
  end if;

  insert into public.attempts (mode, subject_id, exam_sheet_id, started_at, deadline_at,
                               task_ids, max_score, config)
  values ('exam', v_sheet.subject_id, p_sheet_id, now(),
          now() + make_interval(mins => v_sheet.duration_min),
          v_tasks, v_max, jsonb_build_object('marked', '[]'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.server_time() to authenticated;
grant execute on function public.start_exam(uuid) to authenticated;

-- Po upływie czasu (z 15 s tolerancji na ostatni autozapis) albo po oddaniu
-- nie można zmieniać treści odpowiedzi w egzaminie. Punkty (samoocena) nadal tak.
create function public.guard_exam_answers()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_attempt public.attempts;
begin
  select * into v_attempt from public.attempts where id = new.attempt_id;
  if v_attempt.mode = 'exam'
     and (tg_op = 'INSERT' or new.response is distinct from old.response)
     and (v_attempt.submitted_at is not null
          or now() > v_attempt.deadline_at + interval '15 seconds') then
    raise exception 'exam closed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger answers_guard_exam
  before insert or update on public.answers
  for each row execute function public.guard_exam_answers();
