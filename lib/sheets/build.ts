import { parseTaskPayload } from "../schemas";
import type { Subject } from "../subjects";
import { classifyTask } from "./classify";
import { POLSKI_PP_ESSAY_CRITERIA } from "./essay-criteria";
import { splitStimulus } from "./prompt";
import { assignTopic, polishTopic, type TopicCandidate } from "./topic";
import type { Classified, RawTask, RulesEntry } from "./types";

export type TaskDraft = {
  id: string;
  topic: string;
  type: Classified["type"];
  content: Record<string, unknown>;
  answer_key: Record<string, unknown>;
  max_points: number;
  explanation?: string;
  source: "cke";
  source_ref: string;
  published: boolean;
  needs_review: boolean;
  review_notes: string[];
  source_page: number;
  rules_page?: number;
  part: string | null;
};

export type BuildContext = {
  subject: Subject;
  /** np. „polski-pp-2025-maj” — prefiks id zadań */
  sheetKey: string;
  folderRef: string;
  topics: readonly TopicCandidate[];
  fallbackTopic: TopicCandidate;
};

const taskLabelOf = (raw: RawTask) =>
  raw.sub === null ? String(raw.number) : `${raw.number}.${raw.sub}`;
const idOf = (ctx: BuildContext, raw: RawTask) =>
  `${ctx.sheetKey}-z${String(raw.number).padStart(2, "0")}${raw.sub === null ? "" : `-${raw.sub}`}`;

/**
 * Poziomy punktowe CKE („2 pkt – …”, „1 pkt – …”, „0 pkt – …”) → kryteria narastające:
 * poziom k daje (k − poprzedni) punktów, więc suma = maksimum, a samoocena zaznacza kolejne poziomy.
 */
export function parseLevels(text: string): { criterion: string; points: number }[] {
  const levels: { points: number; text: string }[] = [];
  let open = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    // dalej są zasady dla innych form arkusza (np. 600/660) albo osób z dysleksją — nie mieszamy ich z głównym schematem
    if (/^(?:ZASADY OCENIANIA|INFORMACJA O ZASADACH)/.test(line)) break;
    const m = /^(\d+)\s*pkt\s*[–—-]\s*(.*)$/i.exec(line);
    if (m) {
      levels.push({ points: Number(m[1]), text: m[2]!.trim() });
      open = true;
    } else if (/^(?:Uwaga|Przykładow|Rozwi[aą]zanie|Wskazówki)/i.test(line)) open = false;
    else if (open && line && levels.length) levels[levels.length - 1]!.text += ` ${line}`;
  }
  const unique = levels.filter(
    (l, i) => levels.findIndex((o) => o.points === l.points) === i,
  );
  const positive = unique.filter((l) => l.points > 0).sort((a, b) => a.points - b.points);
  let previous = 0;
  return positive.map((l) => {
    const item = {
      criterion: `${l.points} pkt – ${l.text}`.trim(),
      points: l.points - previous,
    };
    previous = l.points;
    return item;
  });
}

const RUBRIC_LINE =
  /^(.*?)[\s–—:-]*\(?\s*(\d+(?:[.,]5)?)\s*(?:pkt|p\.|punkt\w*)\s*\)?\.?$/i;

/** Wiersze schematu z zasad: „opis … 1 pkt”. */
export function parseRubric(text: string): { criterion: string; points: number }[] {
  const items: { criterion: string; points: number }[] = [];
  for (const raw of text.split("\n")) {
    const m = RUBRIC_LINE.exec(raw.trim().replace(/^[-•*]\s*/, ""));
    const points = m ? Number(m[2]!.replace(",", ".")) : 0;
    if (m && m[1]!.trim().length > 2 && points > 0)
      items.push({ criterion: m[1]!.trim(), points });
  }
  return items;
}

/** „Nazwa epoki: średniowiecze” → obie formy: pełna i sama odpowiedź po dwukropku. */
function acceptedVariants(inline: string | undefined): string[] {
  if (!inline || inline.length > 120) return ["?"];
  const afterColon = inline.includes(": ")
    ? inline.split(": ").slice(1).join(": ").trim()
    : "";
  return afterColon ? [inline, afterColon] : [inline];
}

/**
 * Część arkuszy ma w PDF podwójną warstwę tekstu: polecenie występuje dwa razy (raz sklejone z kolumn,
 * raz czysto liniami). Gdy początek polecenia powtarza się, zostawiamy drugą (czystszą) kopię.
 */
function dedupePrompt(prompt: string): string {
  const head = (prompt.split("\n")[0] ?? "").slice(0, 60);
  if (head.length < 25) return prompt;
  const again = prompt.indexOf(head, head.length);
  return again > 0 ? prompt.slice(again) : prompt;
}

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

/** Składa wpis zadania zgodny ze schematami Zod; niepewności trafiają do review_notes. */
export function buildTask(
  raw: RawTask,
  rules: RulesEntry | undefined,
  ctx: BuildContext,
  assets: { url: string; alt: string }[],
): TaskDraft {
  const c = classifyTask(raw);
  const notes = [...c.notes];
  const answerNotes: string[] = [];

  let points = raw.points ?? rules?.points ?? null;
  if (points === null) {
    points = 1;
    notes.push("punkty ustawione domyślnie na 1");
  } else if (
    raw.points !== null &&
    rules?.points !== undefined &&
    rules.points !== raw.points
  ) {
    notes.push(`punkty w arkuszu (${raw.points}) ≠ punkty w zasadach (${rules.points})`);
  }
  if (!rules) answerNotes.push("brak zadania w zasadach oceniania");

  const stimulus = splitStimulus(dedupePrompt(c.prompt), taskLabelOf(raw));
  if (stimulus.material) {
    const i = notes.findIndex((n) => n.startsWith("długa treść polecenia"));
    if (i >= 0) notes.splice(i, 1);
    notes.push("tekst źródłowy wydzielony z polecenia heurystycznie — sprawdź podział");
  }
  const material = [...raw.shared.map((s) => s.text), stimulus.material]
    .filter(Boolean)
    .join("\n\n");
  for (const s of raw.shared) notes.push(s.note);
  const base: Record<string, unknown> = {
    prompt:
      stimulus.prompt ||
      raw.headerText ||
      `Zadanie ${raw.number}${raw.sub === null ? "" : `.${raw.sub}`}`,
    ...(material ? { material } : {}),
    ...(assets.length ? { assets } : {}),
  };
  if (!c.prompt) notes.push("pusta treść polecenia");

  let content: Record<string, unknown> = base;
  let key: Record<string, unknown> = {};
  const answer = rules?.answer;
  const levels = parseLevels(rules?.text ?? "");
  const shortAnswer =
    rules?.answerRaw && rules.answerRaw.length <= 60 ? rules.answerRaw : null;
  let kind: Classified["type"] = c.type;
  if (kind === "open_short" && !shortAnswer && levels.length > 0) kind = "open_long";

  // klucz z zasad rozstrzyga, czy to jeden, czy wiele poprawnych wyborów
  if (kind === "closed_single" || kind === "closed_multi") {
    if (answer && /^[A-F]$/.test(answer)) kind = "closed_single";
    else if (answer && /^[A-F]{2,}$/.test(answer) && (c.options?.length ?? 0) >= 3)
      kind = "closed_multi";
  }

  if (kind !== c.type) {
    const stale = notes.findIndex((n) => n.startsWith("zadanie otwarte krótkie"));
    if (stale >= 0) notes.splice(stale, 1);
  }

  switch (kind) {
    case "closed_single": {
      const ids = c.options!.map((o) => o.id);
      const letter = answer && /^[A-F]$/.test(answer) ? answer.toLowerCase() : null;
      content = { ...base, options: c.options };
      if (letter && ids.includes(letter)) key = { correct: letter };
      else {
        key = { correct: ids[0] };
        answerNotes.push("nie rozpoznano poprawnej odpowiedzi — ustawiono A");
      }
      break;
    }
    case "closed_multi": {
      const ids = c.options!.map((o) => o.id);
      const letters =
        answer && /^[A-F]{2,6}$/.test(answer)
          ? [...answer].map((l) => l.toLowerCase())
          : [];
      content = { ...base, options: c.options };
      if (letters.length > 0 && letters.every((l) => ids.includes(l)))
        key = { correct: letters };
      else {
        key = { correct: ids.slice(0, 2) };
        answerNotes.push("nie rozpoznano poprawnych odpowiedzi — ustawiono A, B");
      }
      break;
    }
    case "true_false": {
      const verdicts =
        answer && /^[PF]+$/.test(answer) && answer.length === c.statements!.length
          ? [...answer]
          : null;
      content = { ...base, statements: c.statements };
      notes.push(
        "stwierdzenia P/F z tabeli bywają pomieszane z marginesem — porównaj z PDF",
      );
      key = {
        verdicts: c.statements!.map((s, i) => ({
          id: s.id,
          value: verdicts ? verdicts[i] === "P" : true,
        })),
      };
      if (!verdicts)
        answerNotes.push("nie rozpoznano ocen P/F — ustawiono wszystkie jako prawdziwe");
      break;
    }
    case "matching": {
      const pairs = answer
        ? [...answer.matchAll(/(\d)([A-F])|([A-F])(\d)/g)].map((m) => ({
            left: (m[1] ?? m[4])!,
            right: (m[2] ?? m[3])!.toLowerCase(),
          }))
        : [];
      const valid =
        pairs.length === c.left!.length &&
        pairs.every(
          (p) =>
            c.left!.some((l) => l.id === p.left) &&
            c.right!.some((r) => r.id === p.right),
        );
      content = { ...base, left: c.left, right: c.right };
      key = {
        pairs: valid
          ? pairs
          : c.left!.map((l, i) => ({
              left: l.id,
              right: c.right![Math.min(i, c.right!.length - 1)]!.id,
            })),
      };
      if (!valid) answerNotes.push("nie rozpoznano dopasowania — wpisano przykładowe");
      break;
    }
    case "open_short": {
      const text = rules?.text ?? "";
      const inline =
        shortAnswer ??
        /(?:poprawn\w*\s+odpowiedź|odpowiedź)\s*[:–—-]\s*(.+)/i.exec(text)?.[1]?.trim();
      content = {
        ...base,
        answerFormat: inline && /^-?\d+(?:[.,]\d+)?$/.test(inline) ? "number" : "text",
      };
      key = {
        accepted: acceptedVariants(inline),
        ...(text ? { solution: text } : {}),
      };
      if (!inline || inline.length > 120)
        answerNotes.push(
          "nie znaleziono krótkiej odpowiedzi w zasadach — uzupełnij „accepted”",
        );
      else answerNotes.push("sprawdź dopuszczalne warianty odpowiedzi");
      break;
    }
    case "open_long": {
      const text = rules?.text ?? "";
      const rubric = levels.length > 0 ? levels : parseRubric(text);
      const total = sum(rubric.map((r) => r.points));
      const ok = rubric.length > 0 && total === points;
      content = base;
      key = {
        rubric: ok ? rubric : [{ criterion: "(uzupełnij schemat punktowania)", points }],
        modelAnswer: text || "(uzupełnij rozwiązanie wzorcowe)",
      };
      if (!ok)
        answerNotes.push(
          rubric.length
            ? `suma punktów schematu (${total}) ≠ ${points}`
            : "nie rozpoznano schematu punktowania",
        );
      break;
    }
    case "essay": {
      content = {
        ...base,
        form: c.essayForm ?? "inna",
        ...(c.minWords ? { minWords: c.minWords } : {}),
        ...(c.maxWords ? { maxWords: c.maxWords } : {}),
      };
      if (ctx.subject === "polski-pp" && points === 35) {
        key = {
          criteria: POLSKI_PP_ESSAY_CRITERIA,
          modelAnswer: `Pełne tabele kryteriów i uszczegółowienia dla poszczególnych tematów: zasady oceniania, str. ${rules?.page ?? "?"}. Błąd rzeczowy: −1 pkt od KLiK; błąd kardynalny → 0 pkt we wszystkich kryteriach.`,
        };
        answerNotes.push(
          "kryteria wypracowania wg standardowej tabeli CKE (skrócone opisy) — sprawdź z zasadami",
        );
      } else {
        key = {
          criteria: [
            {
              id: "calosc",
              name: "Ocena całej wypowiedzi (podziel na kryteria wg zasad)",
              maxPoints: points,
              descriptors: [
                { points, description: "Spełnia wymagania wg zasad oceniania." },
                { points: 0, description: "Nie spełnia wymagań." },
              ],
            },
          ],
          ...(rules?.text ? { modelAnswer: rules.text.slice(0, 20000) } : {}),
        };
        answerNotes.push("kryteria oceny wypracowania wymagają przepisania z zasad");
      }
      break;
    }
  }
  notes.push(...answerNotes);

  // dział
  let topic: TopicCandidate | null = null;
  if (ctx.subject === "polski-pp") {
    const code = polishTopic(stimulus.prompt, material, raw.part);
    topic = ctx.topics.find((t) => t.code === code) ?? null;
    if (topic) notes.push(`dział ${topic.code} dobrany po słowach kluczowych — sprawdź`);
  } else {
    topic = assignTopic(
      `${raw.headerText} ${raw.lines.map((l) => l.text).join(" ")}`,
      ctx.topics,
    );
  }
  if (!topic) notes.push(`dział nieustalony — ustawiono ${ctx.fallbackTopic.code}`);
  const topicRef = `${ctx.subject}/${(topic ?? ctx.fallbackTopic).code}`;

  // rysunki wspomniane w treści, ale nie znalezione
  if (
    assets.length === 0 &&
    /(rysunk|wykres|schemat|ilustracj|fotografi|mapa)/i.test(`${c.prompt} ${material}`)
  ) {
    notes.push(
      `treść odwołuje się do rysunku/wykresu — dodaj obrazek (arkusz, str. ${raw.startPage})`,
    );
  }

  const draft: TaskDraft = {
    id: idOf(ctx, raw),
    topic: topicRef,
    type: kind,
    content,
    answer_key: key,
    max_points: points,
    ...(rules?.text && kind !== "open_short" && kind !== "open_long" && kind !== "essay"
      ? { explanation: rules.text }
      : {}),
    source: "cke",
    source_ref: `${ctx.folderRef}#zadanie-${raw.number}${raw.sub === null ? "" : `.${raw.sub}`}`,
    published: false,
    needs_review: notes.length > 0,
    review_notes: notes,
    source_page: raw.startPage,
    part: raw.part,
    ...(rules ? { rules_page: rules.page } : {}),
  };

  // pas bezpieczeństwa: wpis musi przejść schematy Zod
  try {
    parseTaskPayload({
      type: draft.type,
      content: draft.content,
      answer_key: draft.answer_key,
    });
  } catch (error) {
    const detail =
      error instanceof Error ? error.message.slice(0, 160) : "błąd walidacji";
    const text = raw.lines.map((l) => l.text).join("\n");
    return {
      ...draft,
      type: "open_long",
      content: { prompt: `${base.prompt as string}${text ? `\n\n${text}` : ""}`.trim() },
      answer_key: {
        rubric: [{ criterion: "(uzupełnij schemat punktowania)", points }],
        modelAnswer: rules?.text || "(uzupełnij)",
      },
      needs_review: true,
      review_notes: [
        ...notes,
        `wpis nie spełniał schematu Zod (${detail}) — ustawiono zadanie otwarte`,
      ],
    };
  }
  draft.published = !draft.needs_review;
  return draft;
}
