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
  config/            exam-schedule.ts — JEDYNE źródło czasów i dat egzaminów
  database.types.ts  GENEROWANE (npm run db:types) — nie edytuj ręcznie
proxy.ts             ochrona stron: niezalogowani → /login (w Next 16 „middleware” to proxy)
content/lessons/     lekcje w MDX
content/tasks/       zadania w JSON (walidowane schematem Zod)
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

## Zasada pracy

**Po każdej zmianie uruchom lint i testy:** `npm run lint && npm test`. Przed zakończeniem większej zmiany uruchom też `npm run build`.
