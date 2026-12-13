const CITY =
  "Kraków|Warszawa|Wrocław|Poznań|Gdańsk|Lublin|Łódź|Katowice|Londyn|Paryż|Białystok|Szczecin";
/** Koniec przypisu bibliograficznego: „…, Wrocław 2019.” albo adres strony („www.focusnauka.pl”). */
const CITATION_END = new RegExp(
  `(?:\\b(?:${CITY})\\s+(?:1[5-9]|20)\\d{2}\\.|\\bwww\\.[\\p{L}\\d.-]+\\.(?:pl|com|org|de|eu)\\b|\\bt\\. [IVX]+, (?:${CITY}) (?:1[5-9]|20)\\d{2}\\.)`,
  "gu",
);
const INTRO = /^(?:Przeczytaj|Zapoznaj się|Poniżej)/i;
const DOTS = /\.{6,}/;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Szum po treści zadania i numer zadania z marginesu wklejony w środek zdania. */
export function cleanPrompt(prompt: string, label?: string): string {
  let out = prompt
    .split("\n")
    .filter((l) => !DOTS.test(l)) // pola odpowiedzi: „Argument 1.: ……”
    .join("\n")
    .replace(/\s*BRUDNOPIS[\s\S]*$/, "") // stopka strony brudnopisu
    .replace(/(?<=\s)\d{1,2}\.\s+(?=[a-ząćęłńóśźż])/g, "") // „podobna 8. do postawy”
    .replace(/(?:jeśli jest fałszywe\.)[\s\S]+$/i, "jeśli jest fałszywe."); // reszta to tekst tabeli P/F
  if (label)
    out = out.replace(new RegExp(`(?<=\\S) ${esc(label)}\\.\\s+(?=\\S)`, "g"), " ");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Rozdziela długie polecenie na polecenie i materiał (tekst źródłowy). W arkuszach CKE pytanie
 * zaczyna się od numeru zadania („13. Wyjaśnij, …”), a tekst źródłowy kończy przypisem — to dwa
 * sygnały podziału (drugi: ostatni przypis bibliograficzny/adres strony). Zdanie wprowadzające
 * („Przeczytaj fragment…”) zostaje przy poleceniu. Gdy nie da się tego ustalić — całość jest poleceniem.
 */
export function splitStimulus(
  raw: string,
  label?: string,
): { prompt: string; material?: string } {
  const text = cleanPrompt(raw, label);
  if (text.length < 700) return { prompt: text };

  let material = "";
  let question = "";

  const paragraphs = text.split("\n\n");
  const marker = label ? new RegExp(`^${esc(label)}\\.\\s+(?=[A-ZĆŁŚŻŹ„"])`) : null;
  let at = -1;
  if (marker)
    for (let i = paragraphs.length - 1; i > 0; i--)
      if (marker.test(paragraphs[i]!)) {
        at = i;
        break;
      }
  if (at > 0) {
    material = paragraphs.slice(0, at).join("\n\n").trim();
    question = paragraphs.slice(at).join("\n\n").replace(marker!, "").trim();
  } else {
    let end = -1;
    for (const m of text.matchAll(CITATION_END)) end = m.index + m[0].length;
    if (end < 0) return { prompt: text };
    material = text.slice(0, end).trim();
    question = text
      .slice(end)
      .replace(/^[\s\]),.;:-]+/, "")
      .trim();
  }
  if (question.length < 20 || question.length > 900 || !/^[A-ZĆŁŚŻŹ„"]/.test(question)) {
    return { prompt: text };
  }

  let intro = "";
  const firstBreak = material.indexOf("\n\n");
  if (firstBreak > 0 && INTRO.test(material) && firstBreak < 220) {
    intro = material.slice(0, firstBreak).trim();
    material = material.slice(firstBreak).trim();
  }
  return { prompt: [intro, question].filter(Boolean).join("\n\n"), material };
}
