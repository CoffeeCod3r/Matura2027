"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

const EmailSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Podaj poprawny adres e-mail")),
});

export async function sendMagicLink(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = EmailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Nieprawidłowy adres e-mail",
    };
  }

  const siteUrl = getPublicEnv().NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin");
  if (!siteUrl) {
    return {
      status: "error",
      message: "Nie udało się ustalić adresu aplikacji. Ustaw NEXT_PUBLIC_SITE_URL.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: `${siteUrl}/auth/callback` },
  });

  if (error) {
    return {
      status: "error",
      message: "Nie udało się wysłać linku. Spróbuj ponownie za chwilę.",
    };
  }
  return {
    status: "sent",
    message: "Wysłaliśmy link do logowania. Sprawdź skrzynkę e-mail.",
  };
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
