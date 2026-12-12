import katex from "katex";
import type { ReactNode } from "react";
import { parseMarkdown, type Inline } from "@/lib/markdown/parse";
import { cn } from "@/lib/utils";

function Math({ tex, display }: { tex: string; display: boolean }) {
  let html: string;
  try {
    // trust: false (domyślnie) — KaTeX nie wykona \href/\includegraphics z treści
    html = katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      output: "htmlAndMathml",
    });
  } catch {
    return <code>{tex}</code>;
  }
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.t) {
      case "text":
        return node.v;
      case "br":
        return <br key={i} />;
      case "bold":
        return <strong key={i}>{renderInline(node.children)}</strong>;
      case "italic":
        return <em key={i}>{renderInline(node.children)}</em>;
      case "code":
        return (
          <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
            {node.v}
          </code>
        );
      case "math":
        return <Math key={i} tex={node.tex} display={false} />;
    }
  });
}

/** Treść zadania: Markdown (akapity, listy, **b**, *i*, `kod`) z wzorami KaTeX ($…$, $$…$$). */
export function Md({ children, className }: { children: string; className?: string }) {
  const blocks = parseMarkdown(children);
  return (
    <div className={cn("space-y-3 leading-relaxed", className)}>
      {blocks.map((block, i) => {
        if (block.type === "math") {
          return (
            <div key={i} className="overflow-x-auto py-1">
              <Math tex={block.tex} display />
            </div>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={i} className="list-disc space-y-1 pl-6">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{renderInline(block.inlines)}</p>;
      })}
    </div>
  );
}
