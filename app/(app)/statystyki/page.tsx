import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Statystyki" };

export default function Page() {
  return (
    <ComingSoon
      title="Statystyki"
      description="Wyniki, trendy i słabe punkty w każdym przedmiocie."
    />
  );
}
