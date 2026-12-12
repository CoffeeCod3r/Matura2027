import { AlertTriangle, Lightbulb, Pin } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

function Block({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon: ReactNode;
  className: string;
  children: ReactNode;
}) {
  return (
    <aside
      role="note"
      aria-label={label}
      className={cn("not-prose my-6 rounded-xl border-l-4 px-4 py-3", className)}
    >
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
        {icon}
        {label}
      </p>
      <div className="lesson-block space-y-3 text-[0.95rem] leading-relaxed">
        {children}
      </div>
    </aside>
  );
}

/** <Przyklad> … </Przyklad> — rozwiązany przykład. */
export function Przyklad({ children }: { children: ReactNode }) {
  return (
    <Block
      label="Przykład"
      icon={<Lightbulb className="size-4" aria-hidden />}
      className="border-sky-500 bg-sky-500/10"
    >
      {children}
    </Block>
  );
}

/** <Uwaga> … </Uwaga> — typowy błąd. */
export function Uwaga({ children }: { children: ReactNode }) {
  return (
    <Block
      label="Uwaga — typowy błąd"
      icon={<AlertTriangle className="size-4" aria-hidden />}
      className="border-amber-500 bg-amber-500/10"
    >
      {children}
    </Block>
  );
}

/** <Zapamietaj> … </Zapamietaj> — kluczowa reguła do zapamiętania. */
export function Zapamietaj({ children }: { children: ReactNode }) {
  return (
    <Block
      label="Zapamiętaj"
      icon={<Pin className="size-4" aria-hidden />}
      className="border-emerald-500 bg-emerald-500/10"
    >
      {children}
    </Block>
  );
}

export const lessonComponents = { Przyklad, Uwaga, Zapamietaj };
