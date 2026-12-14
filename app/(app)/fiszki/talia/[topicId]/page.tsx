import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ChevronLeft, Play, Trash2 } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { Md } from "@/components/markdown/md";
import { buttonVariants } from "@/components/ui/button";
import { deleteCardAction } from "@/lib/flashcards/actions";
import { resolveScopeTopicIds } from "@/lib/flashcards/data";
import { CARD_KIND_LABELS, CardKindSchema } from "@/lib/flashcards/schemas";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Talia fiszek" };

async function Deck({ params }: { params: Promise<{ topicId: string }> }) {
  await connection();
  const { topicId } = await params;
  if (!z.uuid().safeParse(topicId).success) notFound();
  const db = await createClient();
  const { data: topic } = await db
    .from("topics")
    .select("title, cke_code")
    .eq("id", topicId)
    .maybeSingle();
  if (!topic) notFound();

  const ids = (await resolveScopeTopicIds(db, { topicId })) ?? [];
  const { data: cards } = await db
    .from("cards")
    .select("id, kind, front, back, user_id")
    .in("topic_id", ids)
    .order("created_at")
    .limit(500);

  return (
    <>
      <Link
        href="/fiszki"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden /> Fiszki
      </Link>
      <PageHeader
        title={`${topic.cke_code ? `${topic.cke_code} ` : ""}${topic.title}`}
        description={`${cards?.length ?? 0} fiszek w tej talii (z poddziałami).`}
      >
        <Link
          href={`/fiszki/nauka?dzial=${topicId}`}
          className={cn(buttonVariants(), "mt-2")}
        >
          <Play aria-hidden /> Ucz się
        </Link>
      </PageHeader>
      <ul className="space-y-3">
        {(cards ?? []).map((card) => {
          const kind = CardKindSchema.safeParse(card.kind);
          return (
            <li
              key={card.id}
              className="flex gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs text-muted-foreground">
                  {kind.success ? CARD_KIND_LABELS[kind.data] : card.kind}
                  {card.user_id ? " · własna" : " · wbudowana"}
                </p>
                <Md className="font-medium">{card.front}</Md>
                <Md className="text-sm text-muted-foreground">{card.back}</Md>
              </div>
              {card.user_id ? (
                <form action={deleteCardAction}>
                  <input type="hidden" name="cardId" value={card.id} />
                  <button
                    type="submit"
                    aria-label="Usuń fiszkę"
                    className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
                  >
                    <Trash2 aria-hidden />
                  </button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ topicId: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
      <Deck params={params} />
    </Suspense>
  );
}
