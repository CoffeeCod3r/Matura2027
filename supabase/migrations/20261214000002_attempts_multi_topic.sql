-- Test tematyczny może obejmować wiele działów (lub cały przedmiot) — wtedy topic_id jest NULL,
-- a wybór działów zapisuje attempts.config.
alter table public.attempts drop constraint attempts_check4;
