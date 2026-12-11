/**
 * Seed bazy (service role, omija RLS). Idempotentny — można uruchamiać wielokrotnie.
 *  - subjects: z lib/config/exam-schedule.ts
 * TODO: wczytanie content/tasks (JSON) i content/lessons (MDX) po zdefiniowaniu działów.
 */
import { createClient } from "@supabase/supabase-js";
import { getAdminEnv } from "../lib/env";
import { getSubjectRows } from "../lib/config/exam-schedule";
import type { Database } from "../lib/database.types";

async function main() {
  const env = getAdminEnv();
  const supabase = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false },
    },
  );

  const rows = getSubjectRows();
  const { error } = await supabase.from("subjects").upsert(rows, { onConflict: "slug" });
  if (error) throw new Error(`Seed subjects: ${error.message}`);
  console.log(`Seed: zapisano ${rows.length} przedmiotów.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
