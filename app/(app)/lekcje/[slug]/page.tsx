import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { compileMDX } from "next-mdx-remote/rsc";
import { Suspense } from "react";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { ChevronLeft, ClipboardCheck, Clock, Sparkles } from "lucide-react";
import { lessonComponents } from "@/components/lesson/blocks";
import { Button } from "@/components/ui/button";
import { readLessonBody } from "@/lib/content/lessons";
import { collectDescendantIds } from "@/lib/curriculum/tree";
import { createClient } from "@/lib/supabase/server";
import { startTopicTest } from "@/lib/tests/actions";

type Params = Promise<{ slug: string }>;

export const metadata: Metadata = { title: "Lekcja" };

async function Lesson({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const supabase = await createClient();

  const { data: lesson } = await supabase
    .from("lessons")
    .select(
      "title, content_path, est_minutes, topic_id, topics(id, title, cke_code, subject_id, subjects(name, level))",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (!lesson || !lesson.topics) notFound();

  const topic = lesson.topics;
  const body = await readLessonBody(lesson.content_path).catch(() => null);
  if (body === null) notFound();

  const { content } = await compileMDX({
    source: body,
    components: lessonComponents,
    options: {
      mdxOptions: { remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] },
    },
  });

  const { data: siblings } = await supabase
    .from("topics")
    .select("id, parent_id")
    .eq("subject_id", topic.subject_id);
  const ids = collectDescendantIds(topic.id, siblings ?? []);
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .in("topic_id", ids);
  const taskCount = count ?? 0;

  return (
    <article>
      <Link
        href="/mapa-wymagan"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden /> Mapa wymagań
      </Link>
      <header className="mb-6 space-y-1">
        <p className="text-sm text-muted-foreground">
          {topic.subjects?.name} {topic.subjects?.level} · {topic.cke_code} {topic.title}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {lesson.title}
        </h1>
        {lesson.est_minutes ? (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden /> ok. {lesson.est_minutes} min
          </p>
        ) : null}
      </header>

      <div className="prose max-w-none prose-zinc dark:prose-invert">{content}</div>

      <footer className="mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-6">
        <form action={startTopicTest}>
          <input type="hidden" name="topicId" value={topic.id} />
          <Button type="submit" disabled={taskCount === 0}>
            <ClipboardCheck aria-hidden /> Sprawdź się
          </Button>
        </form>
        <Button
          type="button"
          variant="outline"
          disabled
          title="Generowanie fiszek przez AI pojawi się wkrótce"
        >
          <Sparkles aria-hidden /> Zrób fiszki z tej lekcji
        </Button>
        <span className="text-sm text-muted-foreground">
          {taskCount === 0
            ? "Brak zadań z tego działu."
            : `5 losowych zadań z działu (do wyboru: ${taskCount}).`}
        </span>
      </footer>
    </article>
  );
}

export default function LessonPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Ładowanie lekcji…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}
