type Descriptor = { points: number; description: string };
export type EssayCriterion = {
  id: string;
  name: string;
  maxPoints: number;
  descriptors: Descriptor[];
};

/**
 * Kryteria oceny wypracowania z polskiego PP (Formuła 2023, 35 pkt) — takie same w arkuszach 2023–2026:
 * 1 (warunki formalne) + 16 (kompetencje literackie i kulturowe) + 7 (kompozycja) + 11 (język).
 * Opisy poziomów skrócono do najważniejszych cech; pełne tabele są w zasadach oceniania.
 */
export const POLSKI_PP_ESSAY_CRITERIA: EssayCriterion[] = [
  {
    id: "formalne",
    name: "1. Spełnienie formalnych warunków polecenia",
    maxPoints: 1,
    descriptors: [
      {
        points: 1,
        description:
          "Brak błędu kardynalnego; odwołanie do lektury obowiązkowej z listy; wypracowanie przynajmniej częściowo dotyczy problemu z polecenia i jest przynajmniej częściowo argumentacyjne.",
      },
      {
        points: 0,
        description:
          "Któryś z warunków niespełniony albo praca w formie planu/punktów. Wtedy w pozostałych kryteriach 0 pkt.",
      },
    ],
  },
  {
    id: "klik",
    name: "2. Kompetencje literackie i kulturowe (KLiK)",
    maxPoints: 16,
    descriptors: klikDescriptors(),
  },
  {
    id: "struktura",
    name: "3a. Struktura wypowiedzi",
    maxPoints: 3,
    descriptors: [
      {
        points: 3,
        description:
          "Elementy treściowe zorganizowane problemowo; podział poprawny w skali ogólnej (wstęp, rozwinięcie, zakończenie) i w akapitach (dopuszczalna 1 usterka).",
      },
      {
        points: 2,
        description:
          "Zorganizowanie problemowe, ale usterki w podziale ogólnym ALBO w akapitach; albo próba organizacji problemowej z poprawnym podziałem.",
      },
      {
        points: 1,
        description:
          "Elementy zorganizowane częściowo problemowo, częściowo formalnie; usterki w podziale; albo usterki w podziale ogólnym ORAZ w akapitach.",
      },
      {
        points: 0,
        description:
          "Organizacja wyłącznie formalna (np. kolejno omawiane teksty) albo zbiór niezależnych elementów.",
      },
    ],
  },
  {
    id: "spojnosc",
    name: "3b. Spójność wypowiedzi",
    maxPoints: 3,
    descriptors: [
      { points: 3, description: "Całość spójna lub najwyżej 2 zaburzenia spójności." },
      { points: 2, description: "3–5 zaburzeń spójności (logiki, uporządkowania)." },
      {
        points: 1,
        description:
          "6–8 zaburzeń spójności LUB wstęp niespójny z częścią zasadniczą ALBO z zakończeniem (albo zakończenie z wstępem ALBO rozwinięciem).",
      },
      {
        points: 0,
        description:
          "9 lub więcej zaburzeń spójności LUB wstęp niespójny z rozwinięciem ORAZ zakończeniem.",
      },
    ],
  },
  {
    id: "styl",
    name: "3c. Styl wypowiedzi",
    maxPoints: 1,
    descriptors: [
      {
        points: 1,
        description:
          "Styl w całości lub w przeważającej części stosowny (adekwatny do odmiany pisanej i sytuacji komunikacyjnej).",
      },
      { points: 0, description: "Styl niestosowny." },
    ],
  },
  {
    id: "srodki",
    name: "4a. Zakres i poprawność środków językowych",
    maxPoints: 7,
    descriptors: srodkiDescriptors(),
  },
  {
    id: "ortografia",
    name: "4b. Poprawność ortograficzna",
    maxPoints: 2,
    descriptors: [
      {
        points: 2,
        description:
          "Bezbłędnie albo nie więcej niż 1 błąd ortograficzny (dysleksja: do 4).",
      },
      { points: 1, description: "2–4 błędy ortograficzne (dysleksja: 5–8)." },
      { points: 0, description: "5 lub więcej błędów ortograficznych (dysleksja: 9+)." },
    ],
  },
  {
    id: "interpunkcja",
    name: "4c. Poprawność interpunkcyjna",
    maxPoints: 2,
    descriptors: [
      {
        points: 2,
        description:
          "Bezbłędnie albo nie więcej niż 8 błędów interpunkcyjnych (dysleksja: do 15).",
      },
      { points: 1, description: "9–16 błędów interpunkcyjnych (dysleksja: 16–30)." },
      {
        points: 0,
        description: "17 lub więcej błędów interpunkcyjnych (dysleksja: 31+).",
      },
    ],
  },
];

/** Tabela KLiK: liczba punktów = grupa (wykorzystanie utworów) × poziom argumentacji i kontekstów. */
function klikDescriptors(): Descriptor[] {
  const groups = [
    { top: 16, name: "Dwa utwory wykorzystane w pełni funkcjonalnie" },
    { top: 12, name: "Jeden utwór w pełni funkcjonalnie, drugi częściowo funkcjonalnie" },
    {
      top: 8,
      name: "Dwa utwory częściowo funkcjonalnie ALBO jeden w pełni, a drugi niefunkcjonalnie",
    },
    { top: 4, name: "Tylko jeden utwór wykorzystany częściowo funkcjonalnie" },
  ];
  const levels = [
    "bogata (w grupach niższych: trafna) argumentacja, funkcjonalnie dwa konteksty, erudycja (w grupach niższych: fragmenty erudycyjne)",
    "zadowalająca argumentacja, co najmniej jeden kontekst funkcjonalnie",
    "zadowalająca/powierzchowna argumentacja, konteksty wykorzystane częściowo funkcjonalnie",
    "powierzchowna argumentacja, brak funkcjonalnie wykorzystanych kontekstów",
  ];
  const out: Descriptor[] = [];
  for (const g of groups) {
    levels.forEach((level, i) => {
      out.push({ points: g.top - i, description: `${g.name}; ${level}.` });
    });
  }
  out.push({
    points: 0,
    description:
      "Żaden utwór nie został wykorzystany nawet częściowo funkcjonalnie. Za każdy błąd rzeczowy odejmuje się 1 pkt (bez punktów ujemnych); przy 0 pkt w tym kryterium pozostałe też 0.",
  });
  return out;
}

/** Punkty = baza zakresu środków minus stopień „liczby błędów” (≤5, 6–8, 9–11, 12–14, 15–17, 18–21, 22–25, 26+). */
function srodkiDescriptors(): Descriptor[] {
  const bands = [
    "nie więcej niż 5",
    "6–8",
    "9–11",
    "12–14",
    "15–17",
    "18–21",
    "22–25",
    "26 lub więcej",
  ];
  const ranges = [
    { name: "szeroki zakres środków (zróżnicowana składnia i leksyka)", top: 7 },
    {
      name: "zadowalający zakres środków (składnia i leksyka stosowne do tematu)",
      top: 6,
    },
    {
      name: "wąski zakres środków (proste, ograniczone, utrudniające realizację tematu)",
      top: 5,
    },
  ];
  const out: Descriptor[] = [];
  for (let points = 7; points >= 0; points--) {
    const parts: string[] = [];
    for (const r of ranges) {
      const band = r.top - points;
      if (band >= 0 && points > 0)
        parts.push(`${r.name}: ${bands[band]} błędów językowych`);
    }
    if (points === 0) {
      out.push({
        points: 0,
        description:
          "Szeroki zakres: 26 lub więcej błędów; zadowalający: 22 lub więcej; wąski: 18 lub więcej błędów językowych.",
      });
    } else out.push({ points, description: parts.join("; ") + "." });
  }
  return out;
}
