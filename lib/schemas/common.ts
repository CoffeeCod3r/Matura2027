import { z } from "zod";

/** Tekst w Markdown z opcjonalnymi wzorami KaTeX ($...$, $$...$$). */
export const MarkdownSchema = z.string().trim().min(1);

/** Identyfikator opcji/pozycji wewnątrz zadania, np. "a", "b", "1". */
export const ItemIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,16}$/, "Dozwolone: litery, cyfry, _ i -");

export const ItemSchema = z.object({
  id: ItemIdSchema,
  text: MarkdownSchema,
});
export type Item = z.infer<typeof ItemSchema>;

export const AssetSchema = z.object({
  url: z.string().min(1),
  alt: z.string().min(1),
});

/** Pola wspólne dla `content` każdego zadania. */
export const baseContentShape = {
  prompt: MarkdownSchema,
  /** Tekst źródłowy / wykres / dane, do których odnosi się polecenie. */
  material: MarkdownSchema.optional(),
  assets: z.array(AssetSchema).optional(),
};

export function hasUniqueIds(items: readonly { id: string }[]): boolean {
  return new Set(items.map((i) => i.id)).size === items.length;
}

export const uniqueIdsMessage = "Identyfikatory muszą być unikalne";
