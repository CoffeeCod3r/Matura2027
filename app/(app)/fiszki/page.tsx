import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Fiszki" };

export default function Page() {
  return (
    <ComingSoon
      title="Fiszki"
      description="Powtórki rozłożone w czasie (spaced repetition)."
    />
  );
}
