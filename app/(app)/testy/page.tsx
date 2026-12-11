import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Testy" };

export default function Page() {
  return (
    <ComingSoon
      title="Testy"
      description="Testy tematyczne sprawdzające konkretne działy."
    />
  );
}
