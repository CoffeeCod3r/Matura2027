import { Construction } from "lucide-react";
import { PageHeader } from "./page-header";

export function ComingSoon({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center text-muted-foreground">
        <Construction className="size-8" aria-hidden />
        <p>Ta sekcja jest w przygotowaniu.</p>
      </div>
    </>
  );
}
