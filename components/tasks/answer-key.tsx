import { Md } from "@/components/markdown/md";
import type { TaskPayload } from "@/lib/schemas";

const LETTERS = "ABCDEFGHIJKL";

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h4>
  );
}

function Pre({ children }: { children: string }) {
  return (
    <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs">
      {children}
    </pre>
  );
}

/** Klucz odpowiedzi i schemat punktowania — per typ zadania. */
export function AnswerKey({ payload }: { payload: TaskPayload }) {
  switch (payload.type) {
    case "closed_single": {
      const index = payload.content.options.findIndex(
        (o) => o.id === payload.answerKey.correct,
      );
      const option = payload.content.options[index];
      return (
        <div>
          <Heading>Poprawna odpowiedź</Heading>
          <div className="flex gap-2">
            <strong>{LETTERS[index]}.</strong>
            {option ? <Md>{option.text}</Md> : null}
          </div>
        </div>
      );
    }
    case "closed_multi":
      return (
        <div>
          <Heading>Poprawne odpowiedzi</Heading>
          <ul className="space-y-1">
            {payload.content.options.map((o, i) =>
              payload.answerKey.correct.includes(o.id) ? (
                <li key={o.id} className="flex gap-2">
                  <strong>{LETTERS[i]}.</strong>
                  <Md>{o.text}</Md>
                </li>
              ) : null,
            )}
          </ul>
        </div>
      );
    case "true_false":
      return (
        <div>
          <Heading>Poprawna ocena stwierdzeń</Heading>
          <ul className="space-y-1">
            {payload.content.statements.map((s, i) => {
              const verdict = payload.answerKey.verdicts.find(
                (v) => v.id === s.id,
              )?.value;
              return (
                <li key={s.id} className="flex gap-2">
                  <strong>{i + 1}.</strong>
                  <Md className="flex-1">{s.text}</Md>
                  <span className="shrink-0 font-semibold">
                    {verdict ? "Prawda" : "Fałsz"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      );
    case "matching":
      return (
        <div>
          <Heading>Poprawne dopasowanie</Heading>
          <ul className="space-y-1">
            {payload.content.left.map((l, i) => {
              const rightId = payload.answerKey.pairs.find((p) => p.left === l.id)?.right;
              const ri = payload.content.right.findIndex((r) => r.id === rightId);
              return (
                <li key={l.id} className="flex flex-wrap gap-2">
                  <strong>{i + 1}.</strong>
                  <Md>{l.text}</Md>
                  <span aria-hidden>→</span>
                  <strong>{LETTERS[ri]}.</strong>
                  {ri >= 0 ? <Md>{payload.content.right[ri]!.text}</Md> : null}
                </li>
              );
            })}
          </ul>
        </div>
      );
    case "open_short":
      return (
        <div className="space-y-3">
          <div>
            <Heading>Akceptowane odpowiedzi</Heading>
            <p className="font-mono text-sm">
              {payload.answerKey.accepted.join("  ·  ")}
              {payload.content.unit ? ` ${payload.content.unit}` : ""}
              {payload.answerKey.numericTolerance
                ? `  (tolerancja ±${payload.answerKey.numericTolerance})`
                : ""}
            </p>
          </div>
          {payload.answerKey.solution ? (
            <div>
              <Heading>Rozwiązanie</Heading>
              <Md>{payload.answerKey.solution}</Md>
            </div>
          ) : null}
        </div>
      );
    case "open_long":
      return (
        <div className="space-y-3">
          <div>
            <Heading>Schemat punktowania</Heading>
            <ul className="space-y-1">
              {payload.answerKey.rubric.map((r, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-14 shrink-0 font-semibold text-muted-foreground">
                    {r.points} pkt
                  </span>
                  <Md>{r.criterion}</Md>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <Heading>Wzorcowe rozwiązanie</Heading>
            <Md>{payload.answerKey.modelAnswer}</Md>
          </div>
        </div>
      );
    case "essay":
      return (
        <div className="space-y-3">
          <Heading>Kryteria oceny</Heading>
          {payload.answerKey.criteria.map((c) => (
            <div key={c.id} className="rounded-lg border border-border p-3">
              <p className="mb-1 font-medium">
                {c.name}{" "}
                <span className="text-sm text-muted-foreground">
                  (maks. {c.maxPoints} pkt)
                </span>
              </p>
              <ul className="space-y-1 text-sm">
                {[...c.descriptors]
                  .sort((a, b) => b.points - a.points)
                  .map((d) => (
                    <li key={d.points} className="flex gap-3">
                      <span className="w-12 shrink-0 font-semibold text-muted-foreground">
                        {d.points} pkt
                      </span>
                      <Md>{d.description}</Md>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {payload.answerKey.modelAnswer ? (
            <div>
              <Heading>Przykładowa praca</Heading>
              <Md>{payload.answerKey.modelAnswer}</Md>
            </div>
          ) : null}
        </div>
      );
    case "code":
      return (
        <div className="space-y-3">
          <div>
            <Heading>Testy</Heading>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="pr-3 pb-1">#</th>
                    <th className="pr-3 pb-1">Wejście</th>
                    <th className="pb-1">Oczekiwane wyjście</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.answerKey.tests.map((t, i) => (
                    <tr key={i} className="border-t border-border align-top">
                      <td className="py-1 pr-3">
                        {i + 1}
                        {t.hidden ? " (ukryty)" : ""}
                      </td>
                      <td className="py-1 pr-3 whitespace-pre-wrap">{t.input}</td>
                      <td className="py-1 whitespace-pre-wrap">{t.expectedOutput}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {payload.answerKey.referenceSolution ? (
            <div>
              <Heading>Rozwiązanie wzorcowe</Heading>
              <Pre>{payload.answerKey.referenceSolution}</Pre>
            </div>
          ) : null}
        </div>
      );
    case "sql": {
      const { columns, rows } = payload.answerKey.expectedResult;
      return (
        <div className="space-y-3">
          <div>
            <Heading>
              Oczekiwany wynik
              {payload.answerKey.orderMatters ? " (kolejność ma znaczenie)" : ""}
            </Heading>
            <div className="overflow-x-auto">
              <table className="text-left font-mono text-xs">
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c} className="border-b border-border px-3 py-1">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j} className="px-3 py-1">
                          {cell === null ? "NULL" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {payload.answerKey.referenceQuery ? (
            <div>
              <Heading>Zapytanie wzorcowe</Heading>
              <Pre>{payload.answerKey.referenceQuery}</Pre>
            </div>
          ) : null}
        </div>
      );
    }
  }
}
