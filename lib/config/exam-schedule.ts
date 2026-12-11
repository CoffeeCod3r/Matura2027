/**
 * JEDYNE źródło prawdy o czasach i terminach egzaminów (matura 2027, Formuła 2023).
 * Seed (`npm run db:seed`) przepisuje te dane do tabeli `subjects`.
 *
 * UWAGA: terminy główne poniżej pochodzą z doniesień medialnych (Interia, na podstawie
 * komunikatu CKE z 20.08.2026), nie z samego harmonogramu CKE. Godzin rozpoczęcia brak.
 * Zweryfikuj z https://bip.cke.gov.pl/artykul/295/1998/2026-2027 i popraw tutaj;
 * następnie uruchom `npm run db:seed`.
 */
import { z } from "zod";
import { SubjectSchema, SUBJECTS, type Subject } from "../subjects";

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ExamScheduleEntrySchema = z.object({
  /** Czas trwania arkusza w minutach. */
  durationMin: z.number().int().positive(),
  /** Termin główny, część pisemna (YYYY-MM-DD). */
  date: IsoDateSchema,
});
export type ExamScheduleEntry = z.infer<typeof ExamScheduleEntrySchema>;

export const EXAM_SCHEDULE_META = {
  session: "maj 2027",
  /** Cały termin główny (część pisemna). */
  writtenRange: { from: "2027-05-04", to: "2027-05-24" },
  /** Termin dodatkowy (część pisemna); daty poszczególnych przedmiotów nie są znane. */
  additionalTermRange: { from: "2027-06-01", to: "2027-06-16" },
  resitTerm: { from: "2027-08-23", to: "2027-08-24" },
  verifiedAgainstCke: false,
} as const;

export const EXAM_SCHEDULE: Record<Subject, ExamScheduleEntry> = {
  "polski-pp": { durationMin: 240, date: "2027-05-04" },
  "matematyka-pp": { durationMin: 180, date: "2027-05-05" },
  "angielski-pp": { durationMin: 120, date: "2027-05-06" },
  "angielski-pr": { durationMin: 150, date: "2027-05-07" },
  "matematyka-pr": { durationMin: 180, date: "2027-05-11" },
  "fizyka-pr": { durationMin: 210, date: "2027-05-19" },
  "informatyka-pr": { durationMin: 210, date: "2027-05-17" },
};

/** Kolejność wyświetlania przedmiotów. */
export const SUBJECT_ORDER: readonly Subject[] = SubjectSchema.options;

export function getSubjectRows() {
  return SUBJECT_ORDER.map((slug, index) => ({
    slug,
    name: SUBJECTS[slug].name,
    level: SUBJECTS[slug].level,
    exam_duration_min: EXAM_SCHEDULE[slug].durationMin,
    exam_date: EXAM_SCHEDULE[slug].date,
    position: index,
  }));
}
