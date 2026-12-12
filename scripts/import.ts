/**
 * Import treści do bazy: content/curriculum, content/lessons, content/tasks.
 * Waliduje wszystko (Zod) PRZED zapisem; przy błędach nic nie wgrywa.
 * Idempotentny (upsert). Użycie: npm run db:import [-- --dry-run]
 */
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getAdminEnv } from "../lib/env";
import { ImportValidationError } from "../lib/import/issues";
import { loadContent } from "../lib/import/load";
import { writeBundle } from "../lib/import/write";
import type { Database } from "../lib/database.types";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const bundle = loadContent(path.resolve(process.cwd(), "content"));
  const toVerify = bundle.curricula
    .flatMap((c) => c.rows)
    .filter((r) => r.needs_verification).length;
  console.log(
    `Walidacja OK: ${bundle.curricula.length} przedmiotów, ${bundle.curricula.reduce((n, c) => n + c.rows.length, 0)} węzłów (${toVerify} do weryfikacji), ` +
      `${bundle.lessons.length} lekcji, ${bundle.tasks.length} zadań, ${bundle.exams?.length ?? 0} arkuszy.`,
  );
  if (dryRun) return;

  const env = getAdminEnv();
  const db = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false },
    },
  );
  const summary = await writeBundle(db, bundle);
  console.log(
    `Import OK: ${summary.topics} działów/wymagań, ${summary.lessons} lekcji, ${summary.tasks} zadań, ${summary.assets} plików (Storage), ${summary.exams} arkuszy.`,
  );
}

main().catch((error: unknown) => {
  if (error instanceof ImportValidationError) console.error(error.message);
  else console.error(error);
  process.exit(1);
});
