-- Konwerter arkuszy CKE: oznaczenia do weryfikacji, powiązanie zadań z arkuszem i plikami PDF.

alter table public.tasks
  add column needs_review    boolean not null default false,
  add column review_notes    text[]  not null default '{}',
  add column source_sheet_id uuid references public.exam_sheets (id) on delete set null,
  add column source_page     integer check (source_page > 0),   -- strona w arkusz.pdf
  add column rules_page      integer check (rules_page > 0),    -- strona w zasady.pdf
  add column locked          boolean not null default false;    -- zatwierdzone ręcznie: import go nie nadpisuje

create index tasks_needs_review_idx on public.tasks (source_sheet_id) where needs_review;

alter table public.exam_sheets
  add column sheet_pdf   text,                     -- ścieżki w buckecie sheet-pdfs
  add column rules_pdf   text,
  add column audio_file  text,
  add column data_files  text[] not null default '{}';

-- Prywatny bucket na oryginalne arkusze i zasady (podgląd przez podpisane adresy z /admin/review).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sheet-pdfs', 'sheet-pdfs', false, 52428800,
  array['application/pdf', 'audio/mpeg', 'text/plain', 'text/csv', 'application/zip', 'application/octet-stream']
)
on conflict (id) do nothing;
