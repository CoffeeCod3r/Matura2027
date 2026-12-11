-- Opanowanie działu: średnia ważona ze 20 ostatnich ocenionych odpowiedzi użytkownika
-- w dziale (wraz z poddziałami). Waga odpowiedzi = 0.9^(n-1), gdzie n=1 to najnowsza,
-- czyli najnowsza liczy się 1.0, a dwudziesta ok. 0.15.

create view public.topic_mastery
with (security_invoker = true)
as
with recursive tree as (
  select t.id as ancestor_id, t.id as topic_id from public.topics t
  union
  select tr.ancestor_id, c.id
  from tree tr
  join public.topics c on c.parent_id = tr.topic_id
),
scored as (
  select
    at.user_id,
    tr.ancestor_id as topic_id,
    least(a.points / ta.max_points, 1) as ratio,
    row_number() over (
      partition by at.user_id, tr.ancestor_id
      order by a.answered_at desc, a.id desc
    ) as rn
  from public.answers a
  join public.attempts at on at.id = a.attempt_id
  join public.tasks ta on ta.id = a.task_id
  join tree tr on tr.topic_id = ta.topic_id
  where a.points is not null
)
select
  user_id,
  topic_id,
  count(*)::int as answers_counted,
  round(
    100 * sum(power(0.9::numeric, (rn - 1)::numeric) * ratio)
        / sum(power(0.9::numeric, (rn - 1)::numeric)),
    1
  ) as mastery_pct
from scored
where rn <= 20
group by user_id, topic_id;

revoke all on public.topic_mastery from anon;
grant select on public.topic_mastery to authenticated;
