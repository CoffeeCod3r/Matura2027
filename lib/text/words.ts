/** Liczba słów (ciągi znaków rozdzielone białymi znakami; myślnik otoczony spacjami nie liczy się). */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export type WordRangeStatus = "below" | "ok" | "above" | "none";

export function wordRangeStatus(
  count: number,
  min?: number,
  max?: number,
): WordRangeStatus {
  if (min === undefined && max === undefined) return "none";
  if (min !== undefined && count < min) return "below";
  if (max !== undefined && count > max) return "above";
  return "ok";
}
