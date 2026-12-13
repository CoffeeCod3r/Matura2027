import "server-only";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Dostęp do /admin: zalogowany użytkownik. Gdy ustawiono ADMIN_EMAILS (lista po przecinku),
 * dodatkowo adres musi być na liście. Bez ADMIN_EMAILS panel działa tylko poza produkcją.
 */
export async function requireAdmin(): Promise<{ id: string; email: string }> {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login?next=/admin/review");

  const allowed = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const email = (user.email ?? "").toLowerCase();
  if (
    allowed.length > 0 ? !allowed.includes(email) : process.env.NODE_ENV === "production"
  ) {
    notFound();
  }
  return { id: user.id, email };
}
