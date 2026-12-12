export type ResultTask = {
  id: string;
  topicId: string;
  topicLabel: string;
  maxPoints: number;
};
export type ResultAnswer = { taskId: string; points: number | null; timeSpentS: number };

export type TopicResult = {
  topicId: string;
  label: string;
  points: number;
  maxPoints: number;
  pct: number;
  tasks: number;
};

export type ExamSummary = {
  points: number;
  maxPoints: number;
  pct: number;
  /** liczba zadań czekających na samoocenę */
  pending: number;
  unanswered: number;
  byTopic: TopicResult[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;
export const pctOf = (points: number, max: number) =>
  max > 0 ? round2((points / max) * 100) : 0;

export function summarizeExam(
  tasks: readonly ResultTask[],
  answers: readonly ResultAnswer[],
): ExamSummary {
  const byTask = new Map(answers.map((a) => [a.taskId, a]));
  const topics = new Map<string, TopicResult>();
  let points = 0;
  let maxPoints = 0;
  let pending = 0;
  let unanswered = 0;

  for (const task of tasks) {
    const answer = byTask.get(task.id);
    const earned = answer?.points ?? 0;
    if (!answer) unanswered += 1;
    else if (answer.points === null) pending += 1;
    points += earned;
    maxPoints += task.maxPoints;

    const topic = topics.get(task.topicId) ?? {
      topicId: task.topicId,
      label: task.topicLabel,
      points: 0,
      maxPoints: 0,
      pct: 0,
      tasks: 0,
    };
    topic.points = round2(topic.points + earned);
    topic.maxPoints = round2(topic.maxPoints + task.maxPoints);
    topic.tasks += 1;
    topics.set(task.topicId, topic);
  }

  const byTopic = [...topics.values()]
    .map((t) => ({ ...t, pct: pctOf(t.points, t.maxPoints) }))
    .sort((a, b) => a.pct - b.pct || a.label.localeCompare(b.label, "pl"));

  return {
    points: round2(points),
    maxPoints: round2(maxPoints),
    pct: pctOf(points, maxPoints),
    pending,
    unanswered,
    byTopic,
  };
}

/** Próg zdawalności 30% obowiązuje na poziomie podstawowym; PR go nie ma. */
export function passThreshold(level: string): number | null {
  return level === "PP" ? 30 : null;
}

export type PreviousAttempt = {
  id: string;
  submittedAt: string;
  pct: number;
  seconds: number;
};

/** Porównanie z poprzednimi podejściami: różnica do ostatniego i do najlepszego wyniku. */
export function compareWithPrevious(
  currentPct: number,
  previous: readonly PreviousAttempt[],
) {
  if (previous.length === 0) return null;
  const last = [...previous].sort((a, b) =>
    b.submittedAt.localeCompare(a.submittedAt),
  )[0]!;
  const best = Math.max(...previous.map((p) => p.pct));
  return {
    vsLast: round2(currentPct - last.pct),
    vsBest: round2(currentPct - best),
    best,
    attempts: previous.length,
  };
}
