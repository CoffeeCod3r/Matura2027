import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Layers,
  LayoutDashboard,
  ListChecks,
  Map,
  Timer,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Start",
    description: "Twój plan na dziś i postępy w nauce.",
    icon: LayoutDashboard,
  },
  {
    href: "/mapa-wymagan",
    label: "Mapa wymagań",
    shortLabel: "Mapa",
    description: "Wymagania CKE (Formuła 2023) i stopień ich opanowania.",
    icon: Map,
  },
  {
    href: "/lekcje",
    label: "Lekcje",
    shortLabel: "Lekcje",
    description: "Teoria do każdego wymagania w formie krótkich lekcji.",
    icon: BookOpen,
  },
  {
    href: "/zadania",
    label: "Zadania",
    shortLabel: "Zadania",
    description: "Zadania do samodzielnego rozwiązywania z podpowiedziami.",
    icon: ListChecks,
  },
  {
    href: "/testy",
    label: "Testy",
    shortLabel: "Testy",
    description: "Testy tematyczne sprawdzające konkretne działy.",
    icon: ClipboardCheck,
  },
  {
    href: "/egzaminy",
    label: "Egzaminy",
    shortLabel: "Egzaminy",
    description: "Pełne arkusze na czas, tak jak na prawdziwej maturze.",
    icon: Timer,
  },
  {
    href: "/fiszki",
    label: "Fiszki",
    shortLabel: "Fiszki",
    description: "Powtórki rozłożone w czasie (spaced repetition).",
    icon: Layers,
  },
  {
    href: "/statystyki",
    label: "Statystyki",
    shortLabel: "Statystyki",
    description: "Wyniki, trendy i słabe punkty w każdym przedmiocie.",
    icon: BarChart3,
  },
] as const;

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
