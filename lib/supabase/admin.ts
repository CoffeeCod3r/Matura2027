import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getAdminEnv } from "@/lib/env";
import type { Database } from "@/lib/database.types";

/** Klient z kluczem service role — omija RLS. Tylko serwer (seed, zapis treści). */
export function createAdminClient() {
  const env = getAdminEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}
