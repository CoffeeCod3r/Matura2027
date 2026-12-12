/**
 * Minimalny parser Markdown + KaTeX dla treści zadań:
 * akapity, listy „- ”, **pogrubienie**, *kursywa*, `kod`, $wzór$, $$wzór blokowy$$.
 * Zwraca drzewo (bez HTML), więc wynik jest bezpieczny do renderowania w React.
 */
export type Inline =
  | { t: "text"; v: string }
  | { t: "bold"; children: Inline[] }
  | { t: "italic"; children: Inline[] }
  | { t: "code"; v: string }
  | { t: "math"; tex: string }
  | { t: "br" };

export type Block =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "list"; items: Inline[][] }
  | { type: "math"; tex: string };

function findClosing(src: string, from: number, token: string): number {
  let i = from;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src.startsWith(token, i)) return i;
    i += 1;
  }
  return -1;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", v: text });
    text = "";
  };

  let i = 0;
  while (i < src.length) {
    const c = src[i]!;

    if (c === "\\" && (src[i + 1] === "$" || src[i + 1] === "*" || src[i + 1] === "`")) {
      text += src[i + 1];
      i += 2;
    } else if (c === "\n") {
      flush();
      out.push({ t: "br" });
      i += 1;
    } else if (c === "$") {
      const end = findClosing(src, i + 1, "$");
      const tex = end > i + 1 ? src.slice(i + 1, end) : "";
      const valid = tex && !tex.includes("\n") && tex.trim() === tex;
      if (valid) {
        flush();
        out.push({ t: "math", tex });
        i = end + 1;
      } else {
        text += c;
        i += 1;
      }
    } else if (c === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: "code", v: src.slice(i + 1, end) });
        i = end + 1;
      } else {
        text += c;
        i += 1;
      }
    } else if (src.startsWith("**", i)) {
      const end = findClosing(src, i + 2, "**");
      if (end > i + 2) {
        flush();
        out.push({ t: "bold", children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
      } else {
        text += "**";
        i += 2;
      }
    } else if (c === "*") {
      const end = findClosing(src, i + 1, "*");
      if (end > i + 1 && src[i + 1] !== " ") {
        flush();
        out.push({ t: "italic", children: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
      } else {
        text += c;
        i += 1;
      }
    } else {
      text += c;
      i += 1;
    }
  }
  flush();
  return out;
}

function parseTextBlocks(chunk: string): Block[] {
  return chunk
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((paragraph): Block => {
      const lines = paragraph.split("\n");
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
        return {
          type: "list",
          items: lines.map((l) => parseInline(l.replace(/^\s*[-•]\s+/, ""))),
        };
      }
      return { type: "paragraph", inlines: parseInline(paragraph) };
    });
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let rest = src;
  while (rest.length > 0) {
    const start = rest.indexOf("$$");
    const end = start === -1 ? -1 : rest.indexOf("$$", start + 2);
    if (start === -1 || end === -1) {
      blocks.push(...parseTextBlocks(rest));
      break;
    }
    blocks.push(...parseTextBlocks(rest.slice(0, start)));
    const tex = rest.slice(start + 2, end).trim();
    if (tex) blocks.push({ type: "math", tex });
    rest = rest.slice(end + 2);
  }
  return blocks;
}
