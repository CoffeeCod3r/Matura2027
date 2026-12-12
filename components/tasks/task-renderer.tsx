"use client";

import { useId } from "react";
import { Md } from "@/components/markdown/md";
import { getPublicEnv } from "@/lib/env";
import type { ItemMark } from "@/lib/grading";
import { resolveAssetUrl } from "@/lib/tasks/assets";
import type { RenderableTask, ResponseOf, TaskResponse } from "@/lib/tasks/types";
import { OptionsInput, TrueFalseInput } from "./choice-inputs";
import { MatchingInput } from "./matching-input";
import { CodeInput, EssayInput, LongAnswerInput, ShortAnswerInput } from "./text-inputs";

export type TaskRendererProps = {
  task: RenderableTask;
  value: TaskResponse;
  onChange: (value: TaskResponse) => void;
  /** Tryb tylko do odczytu (po sprawdzeniu / na ekranie wyniku). */
  disabled?: boolean;
  /** Oznaczenia poprawności z oceny automatycznej. */
  marks?: Record<string, ItemMark>;
};

function Assets({ assets }: { assets: { url: string; alt: string }[] | undefined }) {
  if (!assets?.length) return null;
  const supabaseUrl = getPublicEnv().NEXT_PUBLIC_SUPABASE_URL;
  return (
    <div className="flex flex-wrap gap-3">
      {assets.map((asset) => {
        const src = resolveAssetUrl(asset.url, supabaseUrl);
        if (!src) return null;
        return (
          <figure
            key={asset.url}
            className="max-w-full overflow-hidden rounded-lg border border-border bg-white p-2"
          >
            {/* Obrazki z Supabase Storage — zewnętrzny adres, bez optymalizatora next/image */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={asset.alt}
              loading="lazy"
              className="mx-auto h-auto max-h-96 max-w-full"
            />
          </figure>
        );
      })}
    </div>
  );
}

/**
 * Renderuje treść zadania i pole odpowiedzi dla każdego z 9 typów (lib/schemas).
 * Kontrolowany: stan odpowiedzi trzyma rodzic (`value`/`onChange`).
 * Nie dostaje klucza odpowiedzi — tylko `content`.
 */
export function TaskRenderer({
  task,
  value,
  onChange,
  disabled,
  marks,
}: TaskRendererProps) {
  const uid = useId();
  const { content } = task;

  return (
    <div className="space-y-4" data-task-type={task.type}>
      <Md className="text-lg">{content.prompt}</Md>
      {content.material ? (
        <aside className="rounded-lg border-l-4 border-border bg-muted/40 px-4 py-3 text-[0.95rem]">
          <Md>{content.material}</Md>
        </aside>
      ) : null}
      <Assets assets={content.assets} />
      {(() => {
        switch (task.type) {
          case "closed_single": {
            const r = value as ResponseOf<"closed_single">;
            return (
              <OptionsInput
                name={uid}
                options={task.content.options}
                multiple={false}
                selected={r.selected ? [r.selected] : []}
                onChange={([selected]) => onChange({ selected: selected ?? "" })}
                disabled={disabled}
                marks={marks}
              />
            );
          }
          case "closed_multi": {
            const r = value as ResponseOf<"closed_multi">;
            return (
              <OptionsInput
                name={uid}
                options={task.content.options}
                multiple
                selected={r.selected}
                onChange={(selected) => onChange({ selected })}
                disabled={disabled}
                marks={marks}
              />
            );
          }
          case "true_false": {
            const r = value as ResponseOf<"true_false">;
            return (
              <TrueFalseInput
                name={uid}
                statements={task.content.statements}
                value={r.verdicts}
                onChange={(verdicts) => onChange({ verdicts })}
                disabled={disabled}
                marks={marks}
              />
            );
          }
          case "matching": {
            const r = value as ResponseOf<"matching">;
            return (
              <MatchingInput
                name={uid}
                content={task.content}
                value={r.pairs}
                onChange={(pairs) => onChange({ pairs })}
                disabled={disabled}
                marks={marks}
              />
            );
          }
          case "open_short": {
            const r = value as ResponseOf<"open_short">;
            return (
              <ShortAnswerInput
                id={uid}
                value={r.text}
                onChange={(text) => onChange({ text })}
                disabled={disabled}
                content={task.content}
              />
            );
          }
          case "open_long": {
            const r = value as ResponseOf<"open_long">;
            return (
              <LongAnswerInput
                id={uid}
                value={r.text}
                onChange={(text) => onChange({ text })}
                disabled={disabled}
                content={task.content}
              />
            );
          }
          case "essay": {
            const r = value as ResponseOf<"essay">;
            return (
              <EssayInput
                id={uid}
                value={r.text}
                onChange={(text) => onChange({ text })}
                disabled={disabled}
                content={task.content}
              />
            );
          }
          case "code": {
            const r = value as ResponseOf<"code">;
            return (
              <div className="space-y-3">
                {task.content.files?.map((file) => (
                  <details key={file.name} className="rounded-lg border border-border">
                    <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                      Plik: {file.name}
                    </summary>
                    <pre className="max-h-64 overflow-auto bg-muted/40 px-3 py-2 font-mono text-xs">
                      {file.content}
                    </pre>
                  </details>
                ))}
                <CodeInput
                  id={uid}
                  value={r.code}
                  onChange={(code) => onChange({ code, language: r.language })}
                  disabled={disabled}
                  language={task.content.language}
                  label="Twój kod"
                />
              </div>
            );
          }
          case "sql": {
            const r = value as ResponseOf<"sql">;
            return (
              <div className="space-y-3">
                <details className="rounded-lg border border-border">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                    Schemat i dane ({task.content.dialect})
                  </summary>
                  <pre className="max-h-64 overflow-auto bg-muted/40 px-3 py-2 font-mono text-xs">
                    {task.content.setupSql}
                  </pre>
                </details>
                <CodeInput
                  id={uid}
                  value={r.query}
                  onChange={(query) => onChange({ query })}
                  disabled={disabled}
                  language="SQL"
                  label="Twoje zapytanie"
                />
              </div>
            );
          }
        }
      })()}
    </div>
  );
}
