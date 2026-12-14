# Maturator

Prywatny system do samodzielnej nauki do **matury 2027** (Formuła 2023, CKE). Użytkownik nie chodzi do szkoły — aplikacja zastępuje nauczyciela: teoria, zadania, fiszki, testy tematyczne i pełne arkusze na czas jak na prawdziwej maturze.

**Przedmioty:** język polski PP, matematyka PP, język angielski PP oraz rozszerzenia: język angielski PR, matematyka PR, fizyka PR, informatyka PR (patrz `lib/subjects.ts`).

**Interfejs w całości po polsku** (teksty UI, komunikaty błędów, metadane, `lang="pl"`). Mobile-first, domyślnie tryb ciemny.

@AGENTS.md

## Stack

- Next.js (App Router) + React + TypeScript `strict`
- Tailwind CSS 4 + shadcn/ui (`components.json`, komponenty w `components/ui`)
- Supabase: Postgres, Auth, Storage, RLS (`@supabase/ssr`, `@supabase/supabase-js`)
- Zod (walidacja), KaTeX (wzory), MDX (lekcje)
- Vitest + Testing Library (unit), Playwright (e2e)
- Deploy: Vercel

## Struktura katalogów

```
app/                 trasy App Router (/, mapa-wymagan, lekcje, zadania, testy, egzaminy, fiszki, statystyki)
components/
  layout/            AppShell, Sidebar (desktop), BottomNav (mobile), PageHeader
  providers/         providery klienckie (motyw)
  ui/                shadcn/ui (generowane — nie edytuj ręcznie bez potrzeby)
lib/                 logika współdzielona: nav, subjects, env (Zod), utils
  schemas/           Zod: kształty JSONB zadań (content, answer_key, response) per typ
  supabase/          klienty: client (przeglądarka), server (cookies), admin (service role), proxy
  auth/              server actions logowania (magic link), safeNextPath
  import/            walidacja (Zod) i zapis content/ do bazy (używa scripts/import.ts)
  curriculum/        drzewo działów, liczniki, zapytania mapy wymagań
  config/            exam-schedule.ts — JEDYNE źródło czasów i dat egzaminów
  database.types.ts  GENEROWANE (npm run db:types) — nie edytuj ręcznie
proxy.ts             ochrona stron: niezalogowani → /login (w Next 16 „middleware” to proxy)
content/curriculum/  drzewo działów i wymagań per przedmiot (JSON, pole verify)
content/lessons/     lekcje w MDX: content/lessons/<przedmiot>/<slug>.mdx
content/tasks/       zadania w JSON: content/tasks/<przedmiot>/<plik>.json (tablica)
supabase/migrations/ migracje SQL (RLS włączone na każdej tabeli)
scripts/             skrypty (seed itp.), uruchamiane przez tsx
e2e/                 testy Playwright
```

Testy jednostkowe leżą obok kodu jako `*.test.ts(x)`.

## Konwencje

- **Komponenty serwerowe domyślnie.** `"use client"` tylko gdy potrzebny stan, efekty lub API przeglądarki; trzymaj je jak najniżej w drzewie.
- **Server Actions do mutacji** (zapis odpowiedzi, postępów, wyników). Bez własnych route handlerów tam, gdzie wystarczy action.
- **Zod na każdej granicy danych:** input server actions, zawartość `content/` (zadania JSON, frontmatter MDX), odpowiedzi z Supabase i API Anthropic, zmienne środowiskowe (`lib/env.ts`). Typy wyprowadzaj z schematów (`z.infer`).
- **Zakaz `any`** (reguła ESLint = error). Dla nieznanych danych używaj `unknown` + Zod.
- Klucze tajne (`SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`) wyłącznie po stronie serwera; nigdy z prefiksem `NEXT_PUBLIC_`.
- Każda tabela w Supabase ma włączone RLS i polityki ograniczające dane do właściciela (`auth.uid()`).
- Wzory matematyczne przez KaTeX (`remark-math` + `rehype-katex`).
- Importy przez alias `@/…`. Formatowanie: Prettier (z pluginem Tailwind).
- Dostępność: semantyczny HTML, `aria-current` w nawigacji, kontrast w trybie ciemnym.

## Komendy

| Komenda              | Działanie                                                                |
| -------------------- | ------------------------------------------------------------------------ |
| `npm run dev`        | serwer deweloperski                                                      |
| `npm run build`      | build produkcyjny                                                        |
| `npm run lint`       | ESLint + `tsc --noEmit`                                                  |
| `npm test`           | Vitest (jednorazowo); `npm run test:watch` — tryb watch                  |
| `npm run test:e2e`   | Playwright                                                               |
| `npm run format`     | Prettier (zapis); `format:check` — tylko sprawdzenie                     |
| `npm run db:start`   | lokalny Supabase w Dockerze (wymaga Docker Desktop)                      |
| `npm run db:reset`   | przebudowa lokalnej bazy z migracji                                      |
| `npm run db:types`   | regeneracja `lib/database.types.ts` z lokalnej bazy — po KAŻDEJ migracji |
| `npm run db:migrate` | `supabase db push` (wymaga Supabase CLI i `supabase link`)               |
| `npm run db:seed`    | wczytuje `content/` do bazy (`scripts/seed.ts`, czyta `.env.local`)      |

Zmienne środowiskowe: skopiuj `.env.example` do `.env.local`.

## Baza i auth

- Tabele: subjects, topics (drzewo `parent_id`, `cke_code`), lessons, tasks, exam_sheets, exam_sheet_tasks, attempts, answers, cards, card_reviews; widok `topic_mastery` (ważona średnia z 20 ostatnich odpowiedzi, waga 0.9^(n-1), wraz z poddziałami).
- Treści (subjects/topics/lessons/tasks/exam_sheets) czytają zalogowani, zapisuje tylko service role (seed). Dane użytkownika (attempts, answers, card_reviews, własne cards) widzi tylko właściciel (RLS).
- `tasks.content` / `answer_key` / `answers.response` waliduj przez `lib/schemas` (`parseTaskPayload`, `parseResponse`). Dodając typ zadania: nowa wartość enum w migracji + plik schematu + wpis w `TASK_SCHEMAS`.
- Zmiana schematu = nowa migracja w `supabase/migrations` (nigdy edycja istniejącej po wdrożeniu) + `npm run db:types`.
- Logowanie: e-mail + magic link (Supabase Auth, PKCE), callback `/auth/callback`. W Supabase (Auth → Sign In / Providers) wyłącz nowe rejestracje po założeniu własnego konta i dodaj adres aplikacji do Redirect URLs.
- Terminy egzaminów edytuj tylko w `lib/config/exam-schedule.ts`, potem `npm run db:seed`. Uwaga: daty pochodzą z doniesień medialnych — zweryfikuj z komunikatem CKE.

## Treści (content/)

- **curriculum/<przedmiot>.json:** `{subject, version, source, nodes:[{cke_code, title, verify?, children?}]}`. `cke_code` musi być unikalny w przedmiocie. `verify: true` = niepewny kod/sformułowanie, do sprawdzenia z informatorem CKE (w bazie: `topics.needs_verification`, na mapie znaczek „do weryfikacji”). Obecne drzewa to REKONSTRUKCJA z pamięci, nie kopia informatora; numeracja szczegółowych wymagań jest wymyślona (stąd verify).
- **lessons/<przedmiot>/<slug>.mdx:** frontmatter `topic` (`przedmiot/cke_code`), `title`, `est_minutes` (opcjonalnie `position`, `published`). Slug = nazwa pliku, unikalny globalnie. Treść: Markdown + KaTeX (`$x# Maturator

Prywatny system do samodzielnej nauki do **matury 2027** (Formuła 2023, CKE). Użytkownik nie chodzi do szkoły — aplikacja zastępuje nauczyciela: teoria, zadania, fiszki, testy tematyczne i pełne arkusze na czas jak na prawdziwej maturze.

**Przedmioty:** język polski PP, matematyka PP, język angielski PP oraz rozszerzenia: język angielski PR, matematyka PR, fizyka PR, informatyka PR (patrz `lib/subjects.ts`).

**Interfejs w całości po polsku** (teksty UI, komunikaty błędów, metadane, `lang="pl"`). Mobile-first, domyślnie tryb ciemny.

@AGENTS.md

## Stack

- Next.js (App Router) + React + TypeScript `strict`
- Tailwind CSS 4 + shadcn/ui (`components.json`, komponenty w `components/ui`)
- Supabase: Postgres, Auth, Storage, RLS (`@supabase/ssr`, `@supabase/supabase-js`)
- Zod (walidacja), KaTeX (wzory), MDX (lekcje)
- Vitest + Testing Library (unit), Playwright (e2e)
- Deploy: Vercel

## Struktura katalogów

```
app/                 trasy App Router (/, mapa-wymagan, lekcje, zadania, testy, egzaminy, fiszki, statystyki)
components/
  layout/            AppShell, Sidebar (desktop), BottomNav (mobile), PageHeader
  providers/         providery klienckie (motyw)
  ui/                shadcn/ui (generowane — nie edytuj ręcznie bez potrzeby)
lib/                 logika współdzielona: nav, subjects, env (Zod), utils
  schemas/           Zod: kształty JSONB zadań (content, answer_key, response) per typ
  supabase/          klienty: client (przeglądarka), server (cookies), admin (service role), proxy
  auth/              server actions logowania (magic link), safeNextPath
  import/            walidacja (Zod) i zapis content/ do bazy (używa scripts/import.ts)
  curriculum/        drzewo działów, liczniki, zapytania mapy wymagań
  config/            exam-schedule.ts — JEDYNE źródło czasów i dat egzaminów
  database.types.ts  GENEROWANE (npm run db:types) — nie edytuj ręcznie
proxy.ts             ochrona stron: niezalogowani → /login (w Next 16 „middleware” to proxy)
content/curriculum/  drzewo działów i wymagań per przedmiot (JSON, pole verify)
content/lessons/     lekcje w MDX: content/lessons/<przedmiot>/<slug>.mdx
content/tasks/       zadania w JSON: content/tasks/<przedmiot>/<plik>.json (tablica)
supabase/migrations/ migracje SQL (RLS włączone na każdej tabeli)
scripts/             skrypty (seed itp.), uruchamiane przez tsx
e2e/                 testy Playwright
```

Testy jednostkowe leżą obok kodu jako `*.test.ts(x)`.

## Konwencje

- **Komponenty serwerowe domyślnie.** `"use client"` tylko gdy potrzebny stan, efekty lub API przeglądarki; trzymaj je jak najniżej w drzewie.
- **Server Actions do mutacji** (zapis odpowiedzi, postępów, wyników). Bez własnych route handlerów tam, gdzie wystarczy action.
- **Zod na każdej granicy danych:** input server actions, zawartość `content/` (zadania JSON, frontmatter MDX), odpowiedzi z Supabase i API Anthropic, zmienne środowiskowe (`lib/env.ts`). Typy wyprowadzaj z schematów (`z.infer`).
- **Zakaz `any`** (reguła ESLint = error). Dla nieznanych danych używaj `unknown` + Zod.
- Klucze tajne (`SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`) wyłącznie po stronie serwera; nigdy z prefiksem `NEXT_PUBLIC_`.
- Każda tabela w Supabase ma włączone RLS i polityki ograniczające dane do właściciela (`auth.uid()`).
- Wzory matematyczne przez KaTeX (`remark-math` + `rehype-katex`).
- Importy przez alias `@/…`. Formatowanie: Prettier (z pluginem Tailwind).
- Dostępność: semantyczny HTML, `aria-current` w nawigacji, kontrast w trybie ciemnym.

## Komendy

| Komenda              | Działanie                                                                |
| -------------------- | ------------------------------------------------------------------------ |
| `npm run dev`        | serwer deweloperski                                                      |
| `npm run build`      | build produkcyjny                                                        |
| `npm run lint`       | ESLint + `tsc --noEmit`                                                  |
| `npm test`           | Vitest (jednorazowo); `npm run test:watch` — tryb watch                  |
| `npm run test:e2e`   | Playwright                                                               |
| `npm run format`     | Prettier (zapis); `format:check` — tylko sprawdzenie                     |
| `npm run db:start`   | lokalny Supabase w Dockerze (wymaga Docker Desktop)                      |
| `npm run db:reset`   | przebudowa lokalnej bazy z migracji                                      |
| `npm run db:types`   | regeneracja `lib/database.types.ts` z lokalnej bazy — po KAŻDEJ migracji |
| `npm run db:migrate` | `supabase db push` (wymaga Supabase CLI i `supabase link`)               |
| `npm run db:seed`    | wczytuje `content/` do bazy (`scripts/seed.ts`, czyta `.env.local`)      |

Zmienne środowiskowe: skopiuj `.env.example` do `.env.local`.

## Baza i auth

- Tabele: subjects, topics (drzewo `parent_id`, `cke_code`), lessons, tasks, exam_sheets, exam_sheet_tasks, attempts, answers, cards, card_reviews; widok `topic_mastery` (ważona średnia z 20 ostatnich odpowiedzi, waga 0.9^(n-1), wraz z poddziałami).
- Treści (subjects/topics/lessons/tasks/exam_sheets) czytają zalogowani, zapisuje tylko service role (seed). Dane użytkownika (attempts, answers, card_reviews, własne cards) widzi tylko właściciel (RLS).
- `tasks.content` / `answer_key` / `answers.response` waliduj przez `lib/schemas` (`parseTaskPayload`, `parseResponse`). Dodając typ zadania: nowa wartość enum w migracji + plik schematu + wpis w `TASK_SCHEMAS`.
- Zmiana schematu = nowa migracja w `supabase/migrations` (nigdy edycja istniejącej po wdrożeniu) + `npm run db:types`.
- Logowanie: e-mail + magic link (Supabase Auth, PKCE), callback `/auth/callback`. W Supabase (Auth → Sign In / Providers) wyłącz nowe rejestracje po założeniu własnego konta i dodaj adres aplikacji do Redirect URLs.
- Terminy egzaminów edytuj tylko w `lib/config/exam-schedule.ts`, potem `npm run db:seed`. Uwaga: daty pochodzą z doniesień medialnych — zweryfikuj z komunikatem CKE.

, `$…$`) i bloki `<Przyklad>`, `<Uwaga>` (typowy błąd), `<Zapamietaj>` — wewnątrz bloku zostaw puste linie wokół treści, inaczej Markdown się nie zparsuje.

- **tasks/<przedmiot>/\*.json:** tablica `{id, topic, type, content, answer_key, max_points?, difficulty?, explanation?, source?, source_ref?}`; `id` = klucz importu (`tasks.external_id`), `content`/`answer_key` wg `lib/schemas`.
- Import niczego nie usuwa z bazy. Każdy błąd walidacji przerywa import przed zapisem i wypisuje wszystkie problemy naraz.
- **Obrazki do zadań:** pliki w `content/assets/<przedmiot>/…` (png/jpg/webp/gif/svg, ≤5 MB); w zadaniu `content.assets: [{url: "<przedmiot>/plik.svg", alt}]`. `db:import` sprawdza, czy plik istnieje, i wgrywa go do publicznego bucketu Storage `task-assets` (upsert). Dozwolone też pełne adresy http(s).
- **Moduł testów (`/testy`):** `lib/tests/create.ts` (`createTest`: przedmiot, działy lub „moje słabe działy” = ≤5 działów z opanowaniem <80%, liczba, trudność easy 1–2/medium 3/hard 4–5, tryb `learn`/`exam` w `attempts.config`), `lib/tests/attempt-actions.ts` (`submitAnswer`, `saveSelfGrade`, `finishAttempt`). Klucz odpowiedzi nigdy nie trafia do klienta przed odpowiedzią (w trybie `exam` — dopiero na ekranie wyniku). `<TaskRenderer>` (`components/tasks`) obsługuje 9 typów i dostaje tylko `content`.
- **Ocenianie (`lib/grading`, czyste funkcje + testy):** closed_single wszystko-albo-nic; closed_multi `max(0, trafione−błędne)/poprawne`; true_false proporcjonalnie per stwierdzenie; matching proporcjonalnie per para (bez kar); open_short automatycznie (liczby z przecinkiem/ułamkami/tolerancją, tekst bez wielkości liter) z możliwością korekty ręcznej; open_long/essay/code/sql — samoocena wg schematu (`buildSelfGradeScheme`/`scoreSelfGrade`). Punkty skalowane do `max_points`.
- **Zeszyt błędów:** tabela `mistakes` (RLS właściciela), funkcje `record_mistake`/`resolve_mistake`; zadanie z wynikiem < max trafia do zeszytu, pełny wynik zamyka wpis. Na razie tylko oznaczanie — widok zeszytu jeszcze nie istnieje.
- **Egzaminy (`/egzaminy`):** arkusze w `content/exams/<przedmiot>/<plik>.json` (`{id, title, year?, session?, duration_min? (domyślnie z exam-schedule.ts), aids[], formula_sheet?, instructions?, tasks:[id | {task, part}]}`; zadania wskazuje się przez `tasks.external_id`; `part` = części arkusza, np. polski PP). Import wymienia przypisanie zadań arkusza w całości. Karta wzorów: plik PDF/obraz w `content/assets/<przedmiot>/` (wgrywany do `task-assets`); obecna `matematyka-pp/karta-wzorow.svg` to ROBOCZA wersja — podmień na oficjalną kartę CKE.
- **Timer egzaminu jest serwerowy:** `start_exam(sheet)` (RPC) ustawia `started_at`/`deadline_at` w bazie i wznawia otwarte podejście (indeks unikalny: jedno otwarte na arkusz). Klient liczy czas względem `server_time()` (`lib/exam/clock.ts`). Autozapis co 5 s (`saveExamProgress`) + kopia w localStorage (`lib/exam/draft.ts`); po terminie (+15 s tolerancji, też trigger `guard_exam_answers` w bazie) odpowiedzi nie zmienią się. Oddanie = `submitExam` → `finalizeExam` (ocena automatyczna, wynik); strony egzaminu same oddają arkusz, gdy czas minął (`finalizeIfExpired`). W trakcie egzaminu `submitAnswer`/`saveSelfGrade`/`finishAttempt` odrzucają próby egzaminacyjne (brak wycieku klucza). Próg 30% tylko dla PP (`passThreshold`). Runner leży w grupie tras `app/(exam)` (bez sidebaru), wynik w `app/(app)`.
- **Testy e2e egzaminu** (`e2e/egzamin.spec.ts`) wymagają działającego lokalnego Supabase i zaimportowanych treści; tworzą własnego użytkownika i krótki arkusz, a czas „przesuwają” przez `attempts.deadline_at` w bazie.
- `/mapa` przekierowuje na `/mapa-wymagan`. „Sprawdź się” / „Test” (server action `startTopicTest`) losuje 5 zadań z działu i poddziałów i zakłada `attempts` (`task_ids`); rozwiązywanie: `/testy/[attemptId]`, wynik i samoocena: `/testy/[attemptId]/wynik`.
- KaTeX: `katex` jest przypięty (overrides) do jednej wersji, bo CSS i HTML z rehype-katex muszą pochodzić z tej samej — rozjazd psuje układ wzorów (np. ≠).

## Arkusze CKE → zadania (`sheet:convert`)

- Pliki wrzucasz do `content/sheets/<przedmiot>/<rok>-<sesja>/` (np. `polski-pp/2025-maj`): `arkusz.pdf`, `zasady.pdf`, opcjonalnie `nagranie.mp3`, pliki danych (txt/csv/zip/sql…) i `sheet.json` (`title`, `duration_min`, `aids`, `instructions`).
- `npm run sheet:convert -- content/sheets/<przedmiot>/<rok>-<sesja> [--dry-run] [--no-figures]` (wymaga lokalnego Supabase i `db:import` — działy muszą być w bazie). Kod: `lib/sheets` (pdfjs-dist + @napi-rs/canvas): `pdf.ts` (tekst z pozycjami, rysunki rastrowe, wycinki PNG), `lines.ts`, `segment.ts` (podział po „Zadanie N.”, punkty, części, materiał wspólny), `classify.ts` (typ zadania), `rules.ts` (klucz z zasad), `build.ts` (wpis zgodny z Zod), `convert.ts`, `store.ts` (zapis).
- Wynik: `tasks.json` w folderze arkusza + zapis do bazy: `exam_sheets` (nieopublikowany), `tasks` (`published=false` gdy `needs_review`), `exam_sheet_tasks`; rysunki → bucket `task-assets` (`<przedmiot>/sheets/<slug>/zNN-K.png`), PDF-y/nagranie/dane → prywatny bucket `sheet-pdfs`.
- Polski PP ma dwa arkusze CKE, więc każdy dostaje własny folder: `<rok>-maj-arkusz1` (testy) i `<rok>-maj-arkusz2` (wypracowanie). Konwerter rozumie format CKE: numery z marginesu przy nagłówkach, podzadania „7.1”, tekst źródłowy części („Część 1…”) dołączany jako `content.material`, schematy poziomowe „2 pkt – … / 1 pkt – …” zamieniane na kryteria narastające (suma = maksimum), klucz po słowie „Rozwiązanie”. Wypracowanie dostaje kryteria zastępcze do przepisania.
- Każda niepewność (dział, brak klucza, nierozpoznany typ, rysunek, suma punktów) = `needs_review: true` + `review_notes`. To heurystyki, nie OCR: skany bez warstwy tekstowej nie zadziałają.
- **`/admin/review`**: kolejka zadań z `needs_review`; widok zadania ma PDF (arkusz/zasady, na właściwej stronie) obok formularza (typ, punkty, dział, JSON treści i klucza, publikacja). Zapis waliduje Zod, zdejmuje flagę i ustawia `tasks.locked` — ponowna konwersja nie nadpisuje zatwierdzonych zadań. Dostęp: zalogowany; `ADMIN_EMAILS` zawęża listę, a bez niej panel działa tylko poza produkcją.
- Po przeglądzie opublikuj arkusz (`exam_sheets.published = true`), by pojawił się w `/egzaminy`.

## Fiszki (FSRS) i zeszyt błędów

- **Fiszki (`/fiszki`)**: algorytm FSRS przez `ts-fsrs` (`lib/flashcards/fsrs.ts`, bez fuzzu — deterministycznie). Talia = dział (z poddziałami), widok per przedmiot z licznikami (`deck_stats`). Typy (`cards.kind` + `cards.data`, schematy w `lib/flashcards/schemas.ts`): `basic`, `formula` (KaTeX), `vocab` (słówko + tłumaczenie + przykład), `reading` (tytuł → autor, epoka, problematyka, motywy). `front`/`back` to zawsze Markdown renderowany przez `Md`.
- **Stan użytkownika**: `card_states` (stan FSRS per użytkownik+fiszka, RLS), historia w `card_reviews` (rating 1–4, `state_before`, stability, difficulty). Ocena = server action `reviewCardAction` (`lib/flashcards/actions.ts`).
- **Kolejka dnia** (RPC `card_queue`): najpierw zaległe wg terminu, potem nowe do limitu 20/dzień (`new_cards_left_today`, doba wg Europe/Warsaw). Sesja `/fiszki/nauka?dzial=<id>|przedmiot=<id>`: spacja odsłania, klawisze 1–4 oceniają (Again/Hard/Good/Easy), gesty po odsłonięciu: lewo = Znowu, dół = Trudne, prawo = Dobrze, góra = Łatwe. Fiszki z terminem < 20 min wracają w tej samej sesji.
- **Własne fiszki**: `/fiszki/dodaj` (formularz), `/fiszki/import` (CSV/JSON, `lib/flashcards/import.ts`; kolumny `id, topic (przedmiot/kod), kind, front, back, example, part_of_speech, note, author, epoch, problems, motifs`; listy po `;` lub `|`; wiersz z `id` aktualizuje zamiast dublować; max 1000 wierszy). Przycisk „Zrób fiszki z tej lekcji” (AI) jest na razie nieaktywny — Prompt 7.
- **Zeszyt błędów (`/bledy`)**: `mistakes` ma `step`, `streak`, `due_at`. Drabina {1, 3, 7} dni: błąd wraca po 1 dniu; kolejny błąd w terminie przesuwa na 3, potem 7 dni; poprawna odpowiedź w terminie zwiększa serię i przesuwa krok; **2 poprawne z rzędu zamykają wpis**; poprawna przed terminem nic nie zmienia; błąd zeruje serię. Logika w SQL (`record_mistake`/`resolve_mistake`), lustro w `lib/mistakes/schedule.ts` (testy). „Powtórz” (`startMistakesReview`) zakłada próbę `topic_test` z zadań po terminie, per przedmiot.
- **Dashboard**: „Do powtórki dziś” = zaległe + nowe fiszki + błędy z terminem (RPC `review_summary`).

## Zasada pracy

**Po każdej zmianie uruchom lint i testy:** `npm run lint && npm test`. Przed zakończeniem większej zmiany uruchom też `npm run build`.
