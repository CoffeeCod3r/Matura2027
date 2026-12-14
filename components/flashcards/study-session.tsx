"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, RotateCw } from "lucide-react";
import { Md } from "@/components/markdown/md";
import { buttonVariants } from "@/components/ui/button";
import { reviewCardAction } from "@/lib/flashcards/actions";
import {
  dueSoon,
  formatInterval,
  previewIntervals,
  RATINGS,
  type RatingValue,
} from "@/lib/flashcards/fsrs";
import type { QueueCard } from "@/lib/flashcards/data";
import { CARD_KIND_LABELS } from "@/lib/flashcards/schemas";
import { cn } from "@/lib/utils";

/** Przesunięcie w pikselach, od którego ruch palca liczy się jako gest. */
const SWIPE_DISTANCE = 70;

/** Gesty po odsłonięciu odpowiedzi: w lewo = Znowu, w dół = Trudne, w prawo = Dobrze, w górę = Łatwe. */
export function ratingFromSwipe(dx: number, dy: number): RatingValue | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 1 : 3;
  return dy > 0 ? 2 : 4;
}

const RATING_STYLES: Record<RatingValue, string> = {
  1: "border-red-500/50 bg-red-500/10 hover:bg-red-500/20",
  2: "border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20",
  3: "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20",
  4: "border-sky-500/50 bg-sky-500/10 hover:bg-sky-500/20",
};

export function StudySession({
  cards,
  title,
  backHref,
}: {
  cards: QueueCard[];
  title: string;
  backHref: string;
}) {
  const [queue, setQueue] = useState<QueueCard[]>(cards);
  const [revealed, setRevealed] = useState(false);
  const [labels, setLabels] = useState<Record<RatingValue, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const total = cards.length;
  const current = queue[0];

  const reveal = useCallback(() => {
    if (!current || revealed) return;
    const now = new Date();
    const due = previewIntervals(current.state, now);
    setLabels({
      1: formatInterval(now, due[1]),
      2: formatInterval(now, due[2]),
      3: formatInterval(now, due[3]),
      4: formatInterval(now, due[4]),
    });
    setRevealed(true);
  }, [current, revealed]);

  const rate = useCallback(
    async (rating: RatingValue) => {
      if (!current || !revealed || busy) return;
      setBusy(true);
      setError(null);
      const result = await reviewCardAction({ cardId: current.id, rating });
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const now = new Date();
      setQueue((q) => {
        const [done, ...rest] = q;
        // fiszki w fazie nauki wracają jeszcze w tej sesji
        return done && dueSoon(result.state, now)
          ? [...rest, { ...done, isNew: false, state: result.state }]
          : rest;
      });
      setReviewed((n) => n + 1);
      setRevealed(false);
      setLabels(null);
    },
    [current, revealed, busy],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === " " || event.key === "Enter") {
        if (!revealed) {
          event.preventDefault();
          reveal();
        }
      } else if (["1", "2", "3", "4"].includes(event.key) && revealed) {
        event.preventDefault();
        void rate(Number(event.key) as RatingValue);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, reveal, rate]);

  if (!current) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto mb-3 size-10 text-emerald-500" aria-hidden />
        <h2 className="text-xl font-semibold">
          {total === 0 ? "Na dziś nic do powtórki" : "Koniec na dziś!"}
        </h2>
        <p className="mt-2 text-muted-foreground">
          {total === 0
            ? "Nie ma zaległych fiszek ani nowych do nauczenia w tym zakresie."
            : `Powtórzono ${reviewed} ${reviewed === 1 ? "fiszkę" : "fiszek"}. Wróć jutro po kolejne.`}
        </p>
        <Link href={backHref} className={cn(buttonVariants({ size: "lg" }), "mt-6")}>
          Wróć do talii
        </Link>
      </div>
    );
  }

  const remaining = queue.length;
  const pointerDown = (event: React.PointerEvent) => {
    start.current = { x: event.clientX, y: event.clientY };
    setDrag({ dx: 0, dy: 0 });
  };
  const pointerMove = (event: React.PointerEvent) => {
    if (!start.current || !revealed) return;
    setDrag({ dx: event.clientX - start.current.x, dy: event.clientY - start.current.y });
  };
  const pointerEnd = (event: React.PointerEvent) => {
    const origin = start.current;
    start.current = null;
    setDrag(null);
    if (!origin) return;
    if (!revealed) {
      reveal(); // dotknięcie lub dowolny gest odsłania odpowiedź
      return;
    }
    const rating = ratingFromSwipe(event.clientX - origin.x, event.clientY - origin.y);
    if (rating) void rate(rating);
  };

  const hint = drag && revealed ? ratingFromSwipe(drag.dx, drag.dy) : null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground">
        <span>{title}</span>
        <span aria-live="polite">
          Pozostało: {remaining}
          {reviewed > 0 ? ` · zrobione: ${reviewed}` : ""}
        </span>
      </div>
      <div
        className="mb-4 h-1.5 overflow-hidden rounded-full bg-secondary"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(reviewed, total)}
        aria-label="Postęp sesji"
      >
        <div
          className="h-full bg-primary transition-all"
          style={{
            width: `${Math.min(100, (reviewed / (reviewed + remaining)) * 100)}%`,
          }}
        />
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label={
          revealed ? "Fiszka z odsłoniętą odpowiedzią" : "Fiszka — odsłoń odpowiedź"
        }
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
        }}
        style={
          drag && revealed
            ? { transform: `translate(${drag.dx / 4}px, ${drag.dy / 4}px)` }
            : undefined
        }
        className={cn(
          "relative flex min-h-64 touch-none flex-col rounded-2xl border bg-card p-6 shadow-sm select-none md:p-8",
          hint ? RATING_STYLES[hint] : "border-border",
        )}
      >
        <span className="absolute top-3 left-4 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
          {CARD_KIND_LABELS[current.kind]}
          {current.isNew ? " · nowa" : ""}
        </span>
        <div className="mt-6 flex flex-1 flex-col justify-center gap-4 text-lg">
          <Md className="text-center text-xl font-medium">{current.front}</Md>
          {revealed ? (
            <>
              <hr className="border-border" />
              <Md className="max-h-[50vh] overflow-y-auto">{current.back}</Md>
            </>
          ) : (
            <p className="text-center text-sm text-muted-foreground">
              Dotknij karty lub naciśnij spację, aby odsłonić odpowiedź.
            </p>
          )}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-md bg-destructive/15 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}

      <div className="mt-4 min-h-24">
        {revealed ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RATINGS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  disabled={busy}
                  onClick={() => void rate(r.value)}
                  aria-keyshortcuts={r.key}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center rounded-xl border text-sm font-medium transition-colors disabled:opacity-50",
                    RATING_STYLES[r.value],
                  )}
                >
                  <span>
                    {r.label} <kbd className="text-xs opacity-60">{r.key}</kbd>
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {labels?.[r.value]}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground md:hidden">
              Gesty: w lewo — znowu, w dół — trudne, w prawo — dobrze, w górę — łatwe.
            </p>
          </>
        ) : (
          <button
            type="button"
            onClick={reveal}
            aria-keyshortcuts="Space"
            className={cn(buttonVariants({ size: "lg" }), "h-14 w-full text-base")}
          >
            <RotateCw aria-hidden /> Pokaż odpowiedź{" "}
            <kbd className="text-xs opacity-60">spacja</kbd>
          </button>
        )}
      </div>
    </div>
  );
}
