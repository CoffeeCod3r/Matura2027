import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = { title: "Logowanie" };

async function LinkError({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  if (error !== "link") return null;
  return (
    <p role="alert" className="mb-4 text-sm text-destructive">
      Link logowania jest nieprawidłowy lub wygasł. Wyślij nowy.
    </p>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2">
            <GraduationCap className="size-6 text-primary" aria-hidden />
            <span className="text-lg font-semibold">Maturator</span>
          </div>
          <CardTitle>Zaloguj się</CardTitle>
          <CardDescription>
            Podaj e-mail — wyślemy Ci jednorazowy link do logowania.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense>
            <LinkError searchParams={searchParams} />
          </Suspense>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
