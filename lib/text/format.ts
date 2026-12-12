/** 75 → "1 min 15 s", 3600 → "1 godz. 0 min", 0 → "0 s". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes} min ${s % 60} s`;
  return `${Math.floor(minutes / 60)} godz. ${minutes % 60} min`;
}

/** 7.5 → "7,5", 3 → "3" (polski zapis dziesiętny). */
export function formatPoints(points: number): string {
  return String(Math.round(points * 100) / 100).replace(".", ",");
}
