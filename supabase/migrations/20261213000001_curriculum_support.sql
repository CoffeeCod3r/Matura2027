-- Wsparcie dla mapy wymagań i testów tematycznych.

-- Pole „do weryfikacji z informatorem CKE” (importowane z content/curriculum).
alter table public.topics
  add column needs_verification boolean not null default false;

-- Lista zadań w próbie (kolejność = kolejność w teście).
alter table public.attempts
  add column task_ids uuid[] not null default '{}';

-- Liczniki lekcji i zadań na dział (bez poddziałów — agregację robi aplikacja).
create view public.topic_content_counts
with (security_invoker = true)
as
select
  t.id as topic_id,
  (select count(*) from public.lessons l where l.topic_id = t.id and l.published)::int as lesson_count,
  (select count(*) from public.tasks k where k.topic_id = t.id and k.published)::int as task_count
from public.topics t;

revoke all on public.topic_content_counts from anon;
grant select on public.topic_content_counts to authenticated;
