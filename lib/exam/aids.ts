import { z } from "zod";

export const AidSchema = z.enum([
  "karta-wzorow",
  "kalkulator-prosty",
  "przybory-geometryczne",
  "slowniki",
]);
export type Aid = z.infer<typeof AidSchema>;

export const AID_LABELS: Record<Aid, string> = {
  "karta-wzorow": "karta wzorów (w panelu bocznym)",
  "kalkulator-prosty": "kalkulator prosty (w panelu bocznym)",
  "przybory-geometryczne": "linijka i cyrkiel (własne)",
  slowniki: "słowniki — wg komunikatu CKE (własne)",
};

export function parseAids(values: readonly string[]): Aid[] {
  return values.flatMap((v) => {
    const parsed = AidSchema.safeParse(v);
    return parsed.success ? [parsed.data] : [];
  });
}
