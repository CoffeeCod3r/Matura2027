import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Egzaminy" };

export default function Page() {
  return (
    <ComingSoon
      title="Egzaminy"
      description="Pełne arkusze na czas, tak jak na prawdziwej maturze."
    />
  );
}
