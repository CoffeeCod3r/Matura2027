import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Mapa wymagań" };

export default function Page() {
  return (
    <ComingSoon
      title="Mapa wymagań"
      description="Wymagania CKE (Formuła 2023) i stopień ich opanowania."
    />
  );
}
