import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Zadania" };

export default function Page() {
  return (
    <ComingSoon
      title="Zadania"
      description="Zadania do samodzielnego rozwiązywania z podpowiedziami."
    />
  );
}
