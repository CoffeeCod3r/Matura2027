import Link from "next/link";
import { LogoutButton } from "@/components/auth/logout-button";
import { PageHeader } from "@/components/layout/page-header";
import { NAV_ITEMS } from "@/lib/nav";
import { SUBJECTS } from "@/lib/subjects";

export default function DashboardPage() {
  const sections = NAV_ITEMS.filter((item) => item.href !== "/");

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Witaj w Maturatorze — Twój nauczyciel na drodze do matury 2027."
      />

      <LogoutButton className="mb-6 md:hidden" />

      <section aria-labelledby="przedmioty" className="mb-8">
        <h2 id="przedmioty" className="mb-3 text-lg font-medium">
          Przedmioty
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(SUBJECTS).map(([slug, { name, level }]) => (
            <li
              key={slug}
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
            >
              <span className="font-medium">{name}</span>
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                {level}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="sekcje">
        <h2 id="sekcje" className="mb-3 text-lg font-medium">
          Przejdź do
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {sections.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex h-full gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent"
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="text-sm text-muted-foreground">{description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
