import { describe, expect, it } from "vitest";
import { cleanPrompt, splitStimulus } from "./prompt";
import { polishTopic } from "./topic";
import { POLSKI_PP_ESSAY_CRITERIA } from "./essay-criteria";
import { EssayAnswerKeySchema } from "../schemas/essay";

describe("splitStimulus", () => {
  const poem = "Zawżdy znajdzie przyczynę, kto zdobyczy pragnie. ".repeat(20);

  it("zostawia krótkie polecenie bez zmian", () => {
    expect(splitStimulus("Wyjaśnij sens zdania.")).toEqual({
      prompt: "Wyjaśnij sens zdania.",
    });
  });

  it("dzieli po numerze zadania z marginesu, zostawiając zdanie wprowadzające", () => {
    const raw = `Przeczytaj fragment Tanga.\n\n${poem}\n\nSławomir Mrożek, Tango, Kraków 1973.\n\n17. Jaką postawę przejawia Artur? Uzasadnij.`;
    const out = splitStimulus(raw, "17");
    expect(out.prompt).toBe(
      "Przeczytaj fragment Tanga.\n\nJaką postawę przejawia Artur? Uzasadnij.",
    );
    expect(out.material).toContain("Mrożek, Tango, Kraków 1973.");
  });

  it("bez numeru dzieli po ostatnim przypisie bibliograficznym", () => {
    const raw = `Przeczytaj wiersz.\n\n${poem}\n\nJan Kochanowski, Tren X, [w:] tegoż, Treny, Wrocław 2019. Czy postawa podmiotu jest podobna do postawy Demeter?`;
    const out = splitStimulus(raw);
    expect(out.prompt).toContain("Czy postawa podmiotu jest podobna");
    expect(out.material).toContain("Wrocław 2019.");
  });

  it("usuwa pola odpowiedzi, brudnopis i numer zadania wklejony w zdanie", () => {
    const cleaned = cleanPrompt(
      "Czy postawa jest podobna 8. do postawy Demeter?\nRozstrzygnięcie: ..........................\nBRUDNOPIS (nie podlega ocenie)",
      "8",
    );
    expect(cleaned).toBe("Czy postawa jest podobna do postawy Demeter?");
  });
});

describe("polishTopic", () => {
  const part2 = "Część 2 — Test historycznoliteracki";
  it("część „w użyciu” nie szuka epok w tekście publicystycznym", () => {
    expect(
      polishTopic(
        "Wyjaśnij, co oznacza współczesne podejście do wojny.",
        "",
        "Część 1 — Test Język polski w użyciu",
      ),
    ).toBe("4.1");
  });
  it("o epoce rozstrzyga pierwszy wymieniony autor", () => {
    expect(
      polishTopic(
        "Czy postawa starego Prometeusza w utworze Zbigniewa Herberta zgadza się z Mitologią Parandowskiego?",
        "",
        part2,
      ),
    ).toBe("2.11");
  });
  it("„której” nie jest Mikołajem Rejem", () => {
    expect(
      polishTopic(
        "Podaj nazwę epoki, w której powstała Rozmowa Mistrza Polikarpa.",
        "",
        part2,
      ),
    ).toBe("2.2");
  });
  it("notatka syntetyzująca to kompozycja wypowiedzi", () => {
    expect(polishTopic("Napisz notatkę syntetyzującą na temat…", "")).toBe("5.3");
  });
});

describe("kryteria wypracowania polski PP", () => {
  it("sumują się do 35 pkt i spełniają schemat Zod", () => {
    expect(POLSKI_PP_ESSAY_CRITERIA.reduce((s, c) => s + c.maxPoints, 0)).toBe(35);
    expect(
      EssayAnswerKeySchema.safeParse({ criteria: POLSKI_PP_ESSAY_CRITERIA }).success,
    ).toBe(true);
    for (const c of POLSKI_PP_ESSAY_CRITERIA) {
      expect(Math.max(...c.descriptors.map((d) => d.points))).toBe(c.maxPoints);
    }
  });
});
