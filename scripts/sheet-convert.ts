/**
 * Konwersja arkusza CKE (PDF) na zadania + arkusz egzaminacyjny.
 * Użycie: npm run sheet:convert -- content/sheets/<przedmiot>/<rok>-<sesja> [--dry-run] [--no-figures]
 *   --dry-run     tylko tasks.json i raport (bez zapisu do bazy i Storage)
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getAdminEnv } from "../lib/env";
import type { Database } from "../lib/database.types";
import { convertFolder, mergeWithExisting } from "../lib/sheets/convert";
import { storeConversion } from "../lib/sheets/store";

async function main() {
  const args = process.argv.slice(2);
  const folderArg = args.find((a) => !a.startsWith("--"));
  if (!folderArg) {
    console.error(
      "Użycie: npm run sheet:convert -- content/sheets/<przedmiot>/<rok>-<sesja> [--dry-run]",
    );
    process.exit(1);
  }
  const dryRun = args.includes("--dry-run");

  const result = await convertFolder(folderArg, {
    curriculumDir: path.resolve(process.cwd(), "content/curriculum"),
    renderFigures: !args.includes("--no-figures"),
  });

  const tasksFile = path.join(result.folder.dir, "tasks.json");
  const merged = mergeWithExisting(result.tasks, tasksFile);
  fs.writeFileSync(tasksFile, JSON.stringify(merged.tasks, null, 2) + "\n", "utf8");

  const review = merged.tasks.filter((t) => t.needs_review).length;
  console.log(
    `Arkusz ${result.folder.slug}: ${result.stats.pages} str., wykryto ${merged.tasks.length} zadań, ${result.figures.length} rysunków.`,
  );
  console.log(
    `Zasady: ${result.files.zasady ? `${result.stats.rulesFound} zadań w ${result.stats.rulesPages} str.` : "brak pliku"}.`,
  );
  console.log(
    `needs_review: ${review}/${merged.tasks.length}${merged.kept ? ` (zachowano ${merged.kept} zatwierdzonych ręcznie)` : ""}.`,
  );
  for (const w of result.warnings) console.log(`  ! ${w}`);
  console.log(`Zapisano ${path.relative(process.cwd(), tasksFile)}`);

  if (dryRun) return;
  if (merged.tasks.length === 0)
    throw new Error("Nie wykryto zadań — nic nie zapisano do bazy.");

  const env = getAdminEnv();
  const db = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
  const summary = await storeConversion(db, result, merged.tasks);
  console.log(
    `Baza: ${summary.tasks} zadań zapisanych (${summary.skippedLocked} zatwierdzonych pominięto), ${summary.figures} rysunków, ${summary.files} plików w Storage.`,
  );
  console.log("Arkusz utworzony jako NIEOPUBLIKOWANY — popraw zadania w /admin/review.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
