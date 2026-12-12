import { Suspense, type ReactNode } from "react";
import { BottomNav } from "./bottom-nav";
import { Sidebar } from "./sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      {/* usePathname na trasach dynamicznych ([slug]) wymaga Suspense przy prerenderingu */}
      <Suspense fallback={null}>
        <Sidebar />
      </Suspense>
      <main className="md:pl-64">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 md:px-8 md:py-10 md:pb-10">
          {children}
        </div>
      </main>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
