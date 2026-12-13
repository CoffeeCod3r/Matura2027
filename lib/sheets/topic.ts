export type TopicCandidate = { code: string; title: string };

const stems = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .split(/[^a-ząćęłńóśźż]+/)
      .filter((w) => w.length >= 5)
      .map((w) => w.slice(0, 5)),
  );

/**
 * Przypisuje zadanie do działu przez zgodność rdzeni słów (pierwsze 5 liter) z tytułem działu.
 * Zwraca null, gdy żaden dział nie ma co najmniej 2 wspólnych rdzeni.
 */
export function assignTopic(
  text: string,
  candidates: readonly TopicCandidate[],
): TopicCandidate | null {
  const taskStems = stems(text);
  let best: { topic: TopicCandidate; score: number } | null = null;
  for (const topic of candidates) {
    let score = 0;
    for (const stem of stems(topic.title)) if (taskStems.has(stem)) score += 1;
    if (score >= 2 && (!best || score > best.score)) best = { topic, score };
  }
  return best?.topic ?? null;
}

/** Liście drzewa działów (bez dzieci) jako kandydaci. */
export function leafCandidates(
  nodes: readonly { cke_code: string; title: string; children?: readonly unknown[] }[],
): TopicCandidate[] {
  const out: TopicCandidate[] = [];
  const walk = (
    list: readonly { cke_code: string; title: string; children?: readonly unknown[] }[],
  ) => {
    for (const node of list) {
      const children = (node.children ?? []) as typeof list;
      if (children.length === 0) out.push({ code: node.cke_code, title: node.title });
      else walk(children);
    }
  };
  walk(nodes);
  return out;
}

const PL: Record<string, string> = {
  ą: "a",
  ć: "c",
  ę: "e",
  ł: "l",
  ń: "n",
  ó: "o",
  ś: "s",
  ź: "z",
  ż: "z",
};

/** „Maj 2025” → „maj-2025”; usuwa polskie znaki i znaki specjalne. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => PL[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type Rule = { code: string; re: RegExp };

/** Pojęcia z polecenia — najbardziej jednoznaczny sygnał działu. */
const POLSKI_CONCEPTS: Rule[] = [
  { code: "5.3", re: /notatk\S*\s+syntetyzując/ },
  { code: "5.2", re: /interpretacj\w* (?:utworu|tekstu|wiersza)/ },
  { code: "5.1", re: /wypracowani|rozprawk/ },
  {
    code: "1.3",
    re: /środk\w* (?:stylistyczn|retoryczn|poetyck|artystyczn)|epitet|metafor|porównani|hiperbol|personifikacj|apostrof|anafor|ironi|paradoks|oksymoron/,
  },
  {
    code: "1.2",
    re: /koncept|gatunk|groteskow|liryk|dramat|epik|bajk|tren\b|pieśń|satyr/,
  },
  { code: "1.6", re: /mit\b|mitu|mitolog|biblij|apokalips|prometeusz|psalm|ewangeli/ },
  { code: "1.5", re: /motyw|topos|symbol|alegori/ },
  {
    code: "3.6",
    re: /perswazj|manipulacj|funkcj\w* (?:impresywn|ekspresywn|poetyck|informacyjn|metajęzyk|fatyczn|dyrektywn)|wartościując|czasowniki w pierwszej osobie/,
  },
  {
    code: "3.2",
    re: /frazeologi|znaczenie wyrazu|wyraz\w* (?:bliskoznaczn|wieloznaczn)|związek frazeologiczn|synonim/,
  },
  { code: "3.1", re: /fleksj|składni|część mowy|imiesłów|wypowiedzeni/ },
  { code: "3.4", re: /ortograf|interpunkcj/ },
  { code: "3.5", re: /błąd\w* językow|poprawność językow(?!.*notatk)/ },
  {
    code: "4.4",
    re: /rysunk|grafik|infografik|fotografi|plakat|mural|karykatur|tabel[ay]\b.*dane/,
  },
  { code: "4.2", re: /argument|teza|tezę|uzasadni\w* stanowisko/ },
];

/** Autorzy i tytuły → epoka (kod w drzewie działów). */
const POLSKI_EPOCHS: Rule[] = [
  {
    code: "2.1",
    re: /parandowski|homer|sofokles|antyg|iliad|odyse|horacy|platon|arystoteles/,
  },
  {
    code: "2.2",
    re: /roland|bogurodzic|średniowiecz|gall anonim|żywot|polikarp|rozmowa mistrza/,
  },
  { code: "2.3", re: /kochanowski|trenach|trenie|mikołaj rej|szymonowic|renesans/ },
  { code: "2.4", re: /morsztyn|sęp szarzyński|baro[ck]|twardowski|naborowski|\bhals/ },
  { code: "2.5", re: /krasicki|naruszewicz|oświecen|kniaźnin|trembecki|niemcewicz/ },
  {
    code: "2.6",
    re: /mickiewicz|słowacki|krasiński|norwid|romantyz|dziady|pan tadeusz|konrad wallenrod|kordian|balladyn/,
  },
  {
    code: "2.7",
    re: /\bprus|sienkiewicz|lalk|orzeszkow|konopnick|pozytywiz|lalka|potop|quo vadis|bolesław/,
  },
  {
    code: "2.8",
    re: /wyspiański|wesel|kasprowicz|tetmajer|młoda polsk|dekadenc|\blange|antoni lange|reymont|żeromski|przybyszewski|staff/,
  },
  {
    code: "2.9",
    re: /gombrowicz|witkacy|schulz|tuwim|lechoń|słonimski|iwaszkiewicz|międzywojn|dwudziestolec|ferdydurke|przedwiośnie/,
  },
  {
    code: "2.10",
    re: /baczyński|borowski|wittlin|gajcy|różewicz|herling|inny świat|okupacj|holocaust|getto|krall|edelman|umschlagplatz|kamienie na szaniec|medaliony/,
  },
  {
    code: "2.11",
    re: /miłosz|herbert|szymborska|mrożek|mrożk|orwell|rok 1984|kapuściński|\blem\b|konwicki|stachura|barańczak|zagajewski|współczesn|końca świata|tango|kołyma/,
  },
];

/** Epoka autora/utworu wymienionego w tekście jako pierwszy („fragment X … do mitu Y”: rozstrzyga X). */
function earliest(text: string): string | null {
  let best: { code: string; at: number } | null = null;
  for (const rule of POLSKI_EPOCHS) {
    const at = text.search(rule.re);
    if (at >= 0 && (!best || at < best.at)) best = { code: rule.code, at };
  }
  return best?.code ?? null;
}

/**
 * Dział dla polskiego PP po słowach kluczowych. Część „Język polski w użyciu” (teksty nieliterackie)
 * dostaje działy 3.x/4.x/5.x — tam epok się nie szuka, bo teksty publicystyczne wspominają
 * „współczesność” czy „wojnę”. W części historycznoliterackiej najpierw liczy się pytanie
 * (utwór, autor), dopiero potem nagłówek materiału. Zwraca null, gdy nic nie pasuje.
 */
export function polishTopic(
  question: string,
  source: string,
  part?: string | null,
): string | null {
  const q = question.toLowerCase();
  for (const rule of POLSKI_CONCEPTS.slice(0, 1)) if (rule.re.test(q)) return "5.3";
  const inUse = part ? /w użyciu/i.test(part) : false;
  if (inUse) {
    if (/rysunk|grafik|infografik|fotografi|plakat|mural|tabel/.test(q)) return "4.4";
    for (const rule of POLSKI_CONCEPTS.slice(2)) {
      if (["1.2", "1.5", "1.6"].includes(rule.code)) continue;
      if (rule.re.test(q)) return rule.code;
    }
    return "4.1";
  }
  const byQuestion = earliest(q);
  if (byQuestion) return byQuestion;
  const byHead = earliest(source.slice(0, 400).toLowerCase());
  if (byHead) return byHead;
  for (const rule of POLSKI_CONCEPTS.slice(1)) if (rule.re.test(q)) return rule.code;
  return null;
}
