"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Flag,
  ListOrdered,
  Maximize,
  Minimize,
  Sigma,
  X,
} from "lucide-react";
import { TaskRenderer } from "@/components/tasks/task-renderer";
import { Button } from "@/components/ui/button";
import { saveExamProgress, submitExam } from "@/lib/exam/actions";
import type { Aid } from "@/lib/exam/aids";
import { ServerClock, formatClock, nextWarning } from "@/lib/exam/clock";
import {
  draftKey,
  mergeDraft,
  parseDraft,
  type AnswerState,
  type Draft,
} from "@/lib/exam/draft";
import { emptyResponse, isAnswered } from "@/lib/tasks/response";
import type { RenderableTask, TaskResponse } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { FormulaSheet } from "./formula-panel";
import { SimpleCalculator } from "./simple-calculator";

export type ExamTask = RenderableTask & { part: string | null };

type Props = {
  attemptId: string;
  title: string;
  subjectLabel: string;
  tasks: ExamTask[];
  saved: Record<string, AnswerState>;
  marked: string[];
  deadlineAt: string;
  serverNow: string;
  aids: Aid[];
  formulaSheetUrl: string | null;
};

type SaveStatus = "saved" | "saving" | "offline" | "dirty";
const AUTOSAVE_MS = 5000;

export function ExamRunner({
  attemptId,
  title,
  subjectLabel,
  tasks,
  saved,
  marked: initialMarked,
  deadlineAt,
  serverNow,
  aids,
  formulaSheetUrl,
}: Props) {
  const router = useRouter();
  const deadlineMs = useMemo(() => new Date(deadlineAt).getTime(), [deadlineAt]);
  const [clock] = useState(
    () => new ServerClock(new Date(serverNow).getTime(), Date.now()),
  );

  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, TaskResponse>>(() =>
    Object.fromEntries(
      Object.entries(saved).map(([id, a]) => [id, a.response as TaskResponse]),
    ),
  );
  const [marked, setMarked] = useState<string[]>(initialMarked);
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.ceil((deadlineMs - new Date(serverNow).getTime()) / 1000)),
  );
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [panel, setPanel] = useState<"formulas" | "calculator" | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // stan „mutowalny” poza renderem (autozapis działa w interwale)
  const responsesRef = useRef(responses);
  const markedRef = useRef(marked);
  const times = useRef<Record<string, number>>(
    Object.fromEntries(Object.entries(saved).map(([id, a]) => [id, a.timeSpentS])),
  );
  const dirty = useRef<Set<string>>(new Set());
  const markedDirty = useRef(false);
  const inFlight = useRef(false);
  const shownWarnings = useRef<Set<number>>(new Set());
  const finished = useRef(false);
  const track = useRef<{ id: string; since: number | null }>({
    id: tasks[0]!.id,
    since: null,
  });

  const task = tasks[index]!;

  // ---- czas spędzony na zadaniu (pauza, gdy karta jest w tle) ----
  const flushTime = useCallback(() => {
    const t = track.current;
    const now = Date.now();
    if (t.since !== null) {
      times.current[t.id] = (times.current[t.id] ?? 0) + (now - t.since) / 1000;
      if (responsesRef.current[t.id]) dirty.current.add(t.id);
      t.since = now;
    }
  }, []);

  useEffect(() => {
    flushTime();
    track.current = { id: task.id, since: document.hidden ? null : Date.now() };
  }, [task.id, flushTime]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        flushTime();
        track.current.since = null;
      } else {
        track.current.since = Date.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flushTime]);

  // ---- kopia lokalna (localStorage) ----
  const writeDraft = useCallback(() => {
    const answers: Draft["answers"] = {};
    for (const [id, response] of Object.entries(responsesRef.current)) {
      answers[id] = { response, timeSpentS: Math.round(times.current[id] ?? 0) };
    }
    const draft: Draft = {
      v: 1,
      savedAt: Date.now(),
      answers,
      dirty: [...dirty.current],
      marked: markedRef.current,
      markedDirty: markedDirty.current,
    };
    try {
      localStorage.setItem(draftKey(attemptId), JSON.stringify(draft));
    } catch {
      /* brak miejsca / tryb prywatny — zostaje zapis do bazy */
    }
  }, [attemptId]);

  // przywrócenie niezapisanych zmian po odświeżeniu/awarii
  useEffect(() => {
    const merged = mergeDraft(
      {
        answers: saved,
        marked: initialMarked,
      },
      parseDraft(localStorage.getItem(draftKey(attemptId))),
    );
    times.current = {
      ...times.current,
      ...Object.fromEntries(
        Object.entries(merged.answers).map(([id, a]) => [id, a.timeSpentS]),
      ),
    };
    dirty.current = new Set(merged.dirty);
    markedDirty.current = merged.markedDirty;
    const restored = Object.fromEntries(
      Object.entries(merged.answers).map(([id, a]) => [id, a.response as TaskResponse]),
    );
    responsesRef.current = restored;
    markedRef.current = merged.marked;
    // przywrócenie kopii lokalnej możliwe dopiero po zamontowaniu (localStorage)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResponses(restored);
    setMarked(merged.marked);
    if (merged.dirty.length > 0 || merged.markedDirty) setStatus("dirty");
    // tylko przy montowaniu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildPayload = useCallback(() => {
    flushTime();
    const answers: Record<string, { response: unknown; timeSpentS: number }> = {};
    for (const id of dirty.current) {
      const response = responsesRef.current[id];
      if (response)
        answers[id] = { response, timeSpentS: Math.round(times.current[id] ?? 0) };
    }
    return {
      attemptId,
      answers,
      ...(markedDirty.current ? { marked: markedRef.current } : {}),
    };
  }, [attemptId, flushTime]);

  // ---- oddanie ----
  const submit = useCallback(async () => {
    if (finished.current) return;
    setSubmitting(true);
    setSubmitError(null);
    writeDraft();
    try {
      const result = await submitExam(buildPayload());
      if (!result.ok) throw new Error(result.message);
      finished.current = true;
      localStorage.removeItem(draftKey(attemptId));
      router.replace(`/egzaminy/podejscie/${attemptId}/wynik`);
    } catch (error) {
      setSubmitting(false);
      setSubmitError(
        error instanceof Error ? error.message : "Brak połączenia z serwerem.",
      );
    }
  }, [attemptId, buildPayload, router, writeDraft]);

  // ---- autozapis co 5 s ----
  const save = useCallback(async () => {
    if (inFlight.current || finished.current) return;
    if (dirty.current.size === 0 && !markedDirty.current) {
      flushTime();
      if (dirty.current.size === 0) return;
    }
    inFlight.current = true;
    setStatus("saving");
    const payload = buildPayload();
    const sentIds = Object.keys(payload.answers);
    const sentResponses = sentIds.map((id) => responsesRef.current[id]);
    const sentMarked = "marked" in payload ? markedRef.current : null;
    try {
      const result = await saveExamProgress(payload);
      if (!result.ok) throw new Error(result.message);
      clock.sync(new Date(result.serverNow).getTime());
      sentIds.forEach((id, i) => {
        if (responsesRef.current[id] === sentResponses[i]) dirty.current.delete(id);
      });
      if (sentMarked && markedRef.current === sentMarked) markedDirty.current = false;
      writeDraft();
      setStatus(dirty.current.size > 0 || markedDirty.current ? "dirty" : "saved");
      setLastSaved(new Date());
      if (result.expired) void submit();
    } catch {
      setStatus("offline");
    } finally {
      inFlight.current = false;
    }
  }, [buildPayload, clock, flushTime, submit, writeDraft]);

  useEffect(() => {
    const id = setInterval(() => void save(), AUTOSAVE_MS);
    return () => clearInterval(id);
  }, [save]);

  // ---- odliczanie, ostrzeżenia, auto-oddanie ----
  useEffect(() => {
    const tick = () => {
      const secs = Math.ceil(clock.remainingMs(deadlineMs) / 1000);
      setRemaining(secs);
      const w = nextWarning(secs, shownWarnings.current);
      if (w !== null && secs > 0) {
        for (const m of [30, 10, 5]) if (m >= w) shownWarnings.current.add(m);
        setWarning(`Zostało ${w} minut do końca egzaminu.`);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadlineMs, clock]);

  const timeUp = remaining <= 0;
  useEffect(() => {
    if (!timeUp) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void submit();
    const retry = setInterval(() => void submit(), 4000); // ponów, gdy brak sieci
    return () => clearInterval(retry);
  }, [timeUp, submit]);

  // ---- ostrzeżenie przy wyjściu ze strony ----
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      writeDraft();
      if (finished.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [writeDraft]);

  // ---- pełny ekran ----
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  // ---- zmiany użytkownika ----
  const onChange = (value: TaskResponse) => {
    setResponses((prev) => ({ ...prev, [task.id]: value }));
    responsesRef.current = { ...responsesRef.current, [task.id]: value };
    dirty.current.add(task.id);
    setStatus((s) => (s === "offline" ? s : "dirty"));
    writeDraft();
  };

  const toggleMark = () => {
    const next = marked.includes(task.id)
      ? marked.filter((id) => id !== task.id)
      : [...marked, task.id];
    setMarked(next);
    markedRef.current = next;
    markedDirty.current = true;
    setStatus((s) => (s === "offline" ? s : "dirty"));
    writeDraft();
  };

  const value = responses[task.id] ?? emptyResponse(task);
  const answeredCount = tasks.filter(
    (t) => responses[t.id] && isAnswered(t, responses[t.id]!),
  ).length;
  const lowTime = remaining <= 5 * 60;

  const groups = useMemo(() => {
    const out: { part: string | null; items: { task: ExamTask; i: number }[] }[] = [];
    tasks.forEach((t, i) => {
      const last = out[out.length - 1];
      if (last && last.part === t.part) last.items.push({ task: t, i });
      else out.push({ part: t.part, items: [{ task: t, i }] });
    });
    return out;
  }, [tasks]);

  const taskList = (
    <nav aria-label="Lista zadań" className="space-y-4">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.part ? (
            <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {g.part}
            </p>
          ) : null}
          <ol className="grid grid-cols-5 gap-1.5">
            {g.items.map(({ task: t, i }) => {
              const done = Boolean(responses[t.id] && isAnswered(t, responses[t.id]!));
              const flagged = marked.includes(t.id);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setIndex(i);
                      setNavOpen(false);
                    }}
                    aria-current={i === index ? "step" : undefined}
                    aria-label={`Zadanie ${i + 1}${done ? ", rozwiązane" : ", puste"}${flagged ? ", wrócę do tego" : ""}`}
                    className={cn(
                      "relative flex h-10 w-full items-center justify-center rounded-md border text-sm font-semibold transition-colors",
                      done ? "border-primary/60 bg-primary/15" : "border-border",
                      i === index && "ring-2 ring-primary",
                    )}
                  >
                    {i + 1}
                    {flagged ? (
                      <Flag
                        className="absolute -top-1.5 -right-1.5 size-3.5 fill-amber-500 text-amber-500"
                        aria-hidden
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Rozwiązane: {answeredCount} / {tasks.length}
      </p>
    </nav>
  );

  const statusText =
    status === "saving"
      ? "Zapisywanie…"
      : status === "offline"
        ? "Brak połączenia — kopia lokalna"
        : status === "dirty"
          ? "Zmiany czekają na zapis"
          : lastSaved
            ? `Zapisano ${lastSaved.toLocaleTimeString("pl-PL")}`
            : "Zapisano";

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-3 py-2 md:px-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">{subjectLabel}</p>
        </div>
        <div
          role="timer"
          aria-live="off"
          data-testid="exam-timer"
          data-remaining={remaining}
          className={cn(
            "font-mono text-2xl font-bold tabular-nums",
            lowTime && "text-red-500",
          )}
        >
          {formatClock(remaining)}
        </div>
        <span
          data-testid="save-status"
          data-status={status}
          aria-live="polite"
          className="hidden text-xs text-muted-foreground sm:inline"
        >
          {statusText}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {aids.includes("karta-wzorow") && formulaSheetUrl ? (
            <Button
              type="button"
              size="sm"
              variant={panel === "formulas" ? "default" : "outline"}
              onClick={() => setPanel(panel === "formulas" ? null : "formulas")}
            >
              <Sigma aria-hidden /> Karta wzorów
            </Button>
          ) : null}
          {aids.includes("kalkulator-prosty") ? (
            <Button
              type="button"
              size="sm"
              variant={panel === "calculator" ? "default" : "outline"}
              onClick={() => setPanel(panel === "calculator" ? null : "calculator")}
            >
              <Calculator aria-hidden /> Kalkulator
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={toggleFullscreen}
            aria-pressed={fullscreen}
          >
            {fullscreen ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
            <span className="sr-only sm:not-sr-only">Pełny ekran</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="lg:hidden"
            variant="outline"
            onClick={() => setNavOpen(true)}
          >
            <ListOrdered aria-hidden /> Zadania
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setConfirming(true)}
            disabled={submitting}
          >
            Oddaj arkusz
          </Button>
        </div>
      </header>

      {warning ? (
        <div
          role="alert"
          data-testid="time-warning"
          className="flex items-center gap-3 bg-amber-500/20 px-4 py-2 text-sm font-medium"
        >
          {warning}
          <button
            type="button"
            className="ml-auto"
            aria-label="Zamknij ostrzeżenie"
            onClick={() => setWarning(null)}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      {status === "offline" ? (
        <div role="status" className="bg-red-500/15 px-4 py-2 text-sm">
          Nie udało się zapisać w bazie. Pracuj dalej — odpowiedzi są w kopii lokalnej i
          zostaną wysłane po odzyskaniu połączenia.
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 py-5 md:px-5">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-24">{taskList}</div>
        </aside>

        <main className="min-w-0 flex-1 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {task.part ? `${task.part} · ` : ""}Zadanie {index + 1} z {tasks.length}
            </span>
            <span>{task.maxPoints} pkt</span>
          </div>
          <TaskRenderer key={task.id} task={task} value={value} onChange={onChange} />
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex(Math.max(0, index - 1))}
              disabled={index === 0}
            >
              <ChevronLeft aria-hidden /> Poprzednie
            </Button>
            <Button
              type="button"
              variant={marked.includes(task.id) ? "default" : "outline"}
              onClick={toggleMark}
              aria-pressed={marked.includes(task.id)}
            >
              <Flag aria-hidden /> Wrócę do tego
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex(Math.min(tasks.length - 1, index + 1))}
              disabled={index === tasks.length - 1}
            >
              Następne <ChevronRight aria-hidden />
            </Button>
          </div>
        </main>

        {panel ? (
          <aside
            aria-label={panel === "formulas" ? "Karta wzorów" : "Kalkulator"}
            className="fixed inset-y-0 right-0 z-40 flex w-[min(30rem,100vw)] flex-col border-l border-border bg-card shadow-xl lg:sticky lg:top-24 lg:z-0 lg:h-fit lg:max-h-[calc(100dvh-7rem)] lg:rounded-xl lg:border lg:shadow-none"
          >
            <div className="flex items-center justify-between border-b px-4 py-2">
              <h2 className="text-sm font-semibold">
                {panel === "formulas" ? "Karta wzorów" : "Kalkulator prosty"}
              </h2>
              <button
                type="button"
                onClick={() => setPanel(null)}
                aria-label="Zamknij panel"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              {panel === "formulas" && formulaSheetUrl ? (
                <FormulaSheet url={formulaSheetUrl} />
              ) : (
                <SimpleCalculator />
              )}
            </div>
          </aside>
        ) : null}
      </div>

      {navOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lista zadań"
          className="fixed inset-0 z-50 overflow-y-auto bg-background/95 p-5 lg:hidden"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Zadania</h2>
            <button
              type="button"
              onClick={() => setNavOpen(false)}
              aria-label="Zamknij listę zadań"
            >
              <X className="size-5" />
            </button>
          </div>
          {taskList}
        </div>
      ) : null}

      {confirming || timeUp ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="oddaj-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-xl">
            {timeUp ? (
              <>
                <h2 id="oddaj-title" className="text-lg font-semibold">
                  Czas minął
                </h2>
                <p className="text-sm">Arkusz jest oddawany automatycznie…</p>
                {submitError ? (
                  <p role="alert" className="text-sm text-red-500">
                    {submitError} Ponawiam próbę.
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <h2 id="oddaj-title" className="text-lg font-semibold">
                  Oddać arkusz?
                </h2>
                <p className="text-sm">
                  Rozwiązane zadania: <strong>{answeredCount}</strong> z {tasks.length}.
                  {tasks.length - answeredCount > 0
                    ? ` Bez odpowiedzi: ${tasks.length - answeredCount}.`
                    : ""}
                  {marked.length > 0
                    ? ` Oznaczone „wrócę do tego”: ${marked.length}.`
                    : ""}{" "}
                  Po oddaniu nie można już zmieniać odpowiedzi.
                </p>
                {submitError ? (
                  <p role="alert" className="text-sm text-red-500">
                    {submitError}
                  </p>
                ) : null}
                <div className="flex gap-3">
                  <Button
                    type="button"
                    onClick={() => void submit()}
                    disabled={submitting}
                  >
                    {submitting ? "Oddawanie…" : "Oddaję"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirming(false)}
                    disabled={submitting}
                  >
                    Wracam do egzaminu
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
