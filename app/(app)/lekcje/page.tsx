import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Lekcje" };

export default function Page() {
  return (
    <ComingSoon
      title="Lekcje"
      description="Teoria do każdego wymagania w formie krótkich lekcji."
    />
  );
}
