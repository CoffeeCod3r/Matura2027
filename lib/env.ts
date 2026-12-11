import { z } from "zod";

const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  /** Opcjonalnie: stały adres aplikacji dla linków w e-mailach (np. https://maturator.vercel.app). */
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
});

const AdminEnvSchema = PublicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

const ServerEnvSchema = AdminEnvSchema.extend({
  ANTHROPIC_API_KEY: z.string().min(1),
});

/** Zmienne `NEXT_PUBLIC_*` muszą być czytane jawnie, by Next podmienił je w bundlu klienta. */
export function getPublicEnv() {
  return PublicEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  });
}

/** Tylko serwer: Supabase z kluczem service role (seed, zapis treści). */
export function getAdminEnv() {
  return AdminEnvSchema.parse({ ...process.env, ...getPublicEnv() });
}

/** Tylko serwer: pełny zestaw, w tym klucz Anthropic. */
export function getServerEnv() {
  return ServerEnvSchema.parse({ ...process.env, ...getPublicEnv() });
}
