import { toParagraphs } from "./lines";
import type { Classified, RawTask } from "./types";

const OPTION = /^([A-F])[.)]\s+(.+)$/;
const NUMBERED = /^(\d{1,2})[.)]\s+(.+)$/;
const ESSAY =
  /(rozprawk|wypracowani|napisz\s+(?:esej|artykuł|felieton|list|opowiadani|charakterystyk|recenzj)|interpretacj\w*\s+(?:porównawcz|wiersz|utwor|fragment))/i;
const MATCH_VERB = /(dopasuj|przyporządkuj|połącz)/i;
const MULTI_HINT =
  /(wszystkie|dwie?\s+(?:poprawn|prawdziw)|zaznacz\s+(?:dwa|dwie|trzy))/i;

const slugId = (value: string) => value.toLowerCase();

function essayForm(text: string): string {
  if (/rozprawk/i.test(text)) return "rozprawka";
  if (/interpretacj/i.test(text)) return "interpretacja";
  if (/streszcz/i.test(text)) return "streszczenie";
  if (/wypracowani/i.test(text)) return "wypracowanie";
  return "inna";
}

type Lists = {
  before: string[];
  options: { id: string; text: string }[];
  numbered: { id: string; text: string }[];
};

/** Rozdziela linie na treść polecenia, opcje A–F i numerowane pozycje. */
function splitLists(task: RawTask): Lists {
  const before: typeof task.lines = [];
  const options: Lists["options"] = [];
  const numbered: Lists["numbered"] = [];
  let mode: "before" | "option" | "numbered" = "before";

  for (const line of task.lines) {
    const opt = OPTION.exec(line.text);
    const num = NUMBERED.exec(line.text);
    const expected = String.fromCharCode(65 + options.length);
    if (opt && opt[1] === expected) {
      options.push({ id: slugId(opt[1]!), text: opt[2]!.trim() });
      mode = "option";
    } else if (num && Number(num[1]) === numbered.length + 1) {
      numbered.push({ id: num[1]!, text: num[2]!.trim() });
      mode = "numbered";
    } else if (mode === "option" && options.length > 0) {
      const o = options[options.length - 1]!;
      o.text = `${o.text} ${line.text}`.trim();
    } else if (mode === "numbered" && numbered.length > 0) {
      const n = numbered[numbered.length - 1]!;
      n.text = `${n.text} ${line.text}`.trim();
    } else {
      before.push(line);
    }
  }
  return { before: toParagraphs(before), options, numbered };
}

/** Proponuje typ zadania i jego treść na podstawie tekstu (heurystyki; niepewności trafiają do `notes`). */
export function classifyTask(task: RawTask): Classified {
  const notes: string[] = [];
  const { before, options, numbered } = splitLists(task);
  const fullText = [task.headerText, ...task.lines.map((l) => l.text)].join(" ");
  const prompt = before.join("\n\n");

  if (prompt.length > 700)
    notes.push(
      "długa treść polecenia — może zawierać tekst źródłowy; rozdziel polecenie i materiał",
    );

  // dopasowanie: lista numerowana + opcje literowe + czasownik
  if (numbered.length >= 2 && options.length >= 2 && MATCH_VERB.test(fullText)) {
    notes.push("typ „dopasowanie” rozpoznany heurystycznie");
    return { type: "matching", prompt, left: numbered, right: options, notes };
  }

  // prawda/fałsz: numerowane stwierdzenia + kolumny P / F
  if (
    numbered.length >= 2 &&
    options.length === 0 &&
    /(?:^|\s)P\s+F(?:\s|$)|prawd|fałsz/i.test(fullText)
  ) {
    const statements = numbered.map((s) => ({
      id: s.id,
      text: s.text
        .replace(/\s+P\s+F\s*$/i, "")
        .replace(/^P\s+F\s+/, "")
        .trim(),
    }));
    return { type: "true_false", prompt, statements, notes };
  }

  if (options.length >= 2) {
    if (options.length >= 3 && MULTI_HINT.test(fullText)) {
      notes.push("rozpoznano wielokrotny wybór (słowa kluczowe w poleceniu) — potwierdź");
      return { type: "closed_multi", prompt, options, notes };
    }
    if (options.some((o) => o.text.length > 220))
      notes.push("bardzo długa opcja — możliwe, że zawiera kolejny tekst");
    return { type: "closed_single", prompt, options, notes };
  }

  if (
    ESSAY.test(fullText) &&
    ((task.points ?? 0) >= 10 || /(?:słów|wyrazów)/i.test(fullText))
  ) {
    const min =
      /(?:nie mniej niż|co najmniej|minimum|min\.)\s*(\d{2,4})\s*(?:słów|wyrazów)/i.exec(
        fullText,
      );
    const max =
      /(?:nie więcej niż|maksymalnie|max\.)\s*(\d{2,4})\s*(?:słów|wyrazów)/i.exec(
        fullText,
      );
    if (!min) notes.push("nie znaleziono minimalnej liczby słów");
    return {
      type: "essay",
      prompt,
      essayForm: essayForm(fullText),
      minWords: min ? Number(min[1]) : undefined,
      maxWords: max ? Number(max[1]) : undefined,
      notes,
    };
  }

  if (numbered.length > 0)
    notes.push("wykryto numerowaną listę, ale nie pasuje do znanego typu");
  if (task.points === null) notes.push("nie wykryto liczby punktów");
  const short = (task.points ?? 1) <= 1;
  notes.push(
    short
      ? "zadanie otwarte krótkie — sprawdź akceptowane odpowiedzi"
      : "zadanie otwarte — sprawdź schemat punktowania",
  );
  return {
    type: short ? "open_short" : "open_long",
    prompt: prompt || task.headerText,
    notes,
  };
}
