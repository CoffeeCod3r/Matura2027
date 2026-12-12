import Link from "next/link";
import { BookOpen, ClipboardCheck, TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { MASTERY_META, masteryLevel } from "@/lib/mastery";
import { startTopicTest } from "@/lib/tests/actions";
import type { TopicNode } from "@/lib/curriculum/tree";
import { cn } from "@/lib/utils";

function MasteryBadge({ pct }: { pct: number | null }) {
  const level = masteryLevel(pct);
  const meta = MASTERY_META[level];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 text-xs"
      title={meta.label}
    >
      <span aria-hidden className={cn("size-2.5 rounded-full", meta.dot)} />
      <span className="text-muted-foreground">
        {pct === null ? meta.label : `${Math.round(pct)}% · ${meta.label}`}
      </span>
    </span>
  );
}

function NodeRow({ node }: { node: TopicNode }) {
  const pl = (n: number, one: string, few: string, many: string) =>
    `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
      <span className="min-w-0 flex-1 basis-48">
        {node.cke_code ? (
          <span className="mr-2 text-xs text-muted-foreground">{node.cke_code}</span>
        ) : null}
        <span className="font-medium">{node.title}</span>
        {node.needs_verification ? (
          <span
            className="ml-2 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 align-middle text-[10px] font-medium text-amber-600 dark:text-amber-400"
            title="Kod lub sformułowanie do sprawdzenia z informatorem CKE"
          >
            <TriangleAlert className="size-3" aria-hidden />
            do weryfikacji
          </span>
        ) : null}
      </span>
      <MasteryBadge pct={node.mastery} />
      <span className="shrink-0 text-xs text-muted-foreground">
        {pl(node.lessonCount, "lekcja", "lekcje", "lekcji")} ·{" "}
        {pl(node.taskCount, "zadanie", "zadania", "zadań")}
      </span>
      <span className="flex shrink-0 gap-1">
        {node.firstLesson ? (
          <Link
            href={`/lekcje/${node.firstLesson.slug}`}
            className={buttonVariants({ variant: "outline", size: "xs" })}
          >
            <BookOpen aria-hidden /> Lekcja
          </Link>
        ) : null}
        {node.taskCount > 0 ? (
          <form action={startTopicTest}>
            <input type="hidden" name="topicId" value={node.id} />
            <Button type="submit" variant="outline" size="xs">
              <ClipboardCheck aria-hidden /> Test
            </Button>
          </form>
        ) : null}
      </span>
    </div>
  );
}

export function TopicTree({ nodes, depth = 0 }: { nodes: TopicNode[]; depth?: number }) {
  return (
    <ul className={cn(depth > 0 && "ml-2 border-l border-border pl-3")}>
      {nodes.map((node) =>
        node.children.length > 0 ? (
          <li key={node.id}>
            <details open={depth === 0 && node.taskCount + node.lessonCount > 0}>
              <summary className="cursor-pointer rounded-md px-1 marker:text-muted-foreground hover:bg-accent/40">
                <span className="inline-block w-[calc(100%-1.25rem)] align-top">
                  <NodeRow node={node} />
                </span>
              </summary>
              <TopicTree nodes={node.children} depth={depth + 1} />
            </details>
          </li>
        ) : (
          <li key={node.id} className="px-1 pl-5">
            <NodeRow node={node} />
          </li>
        ),
      )}
    </ul>
  );
}
