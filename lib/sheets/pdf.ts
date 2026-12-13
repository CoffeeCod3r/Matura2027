import { createCanvas } from "@napi-rs/canvas";
import { groupLines, stripRepeated } from "./lines";
import type { PageImage, PdfContent, Rect, TextItem } from "./types";

// Wersja „legacy” pdfjs działa w Node bez przeglądarkowych API.
type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let cached: Promise<PdfjsModule> | null = null;
const loadPdfjs = () => (cached ??= import("pdfjs-dist/legacy/build/pdf.mjs"));

type Matrix = [number, number, number, number, number, number];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

export async function openPdf(data: Uint8Array) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(data), // pdfjs „zjada” bufor
    useSystemFonts: true,
    verbosity: 0,
  }).promise;
  return { pdfjs, doc };
}

export type OpenedPdf = Awaited<ReturnType<typeof openPdf>>;

/** Rysunki rastrowe na stronie: prostokąt = obraz jednostkowy przekształcony macierzą CTM. */
async function pageImages(
  pdfjs: PdfjsModule,
  page: Awaited<ReturnType<OpenedPdf["doc"]["getPage"]>>,
  pageNumber: number,
  size: { w: number; h: number },
): Promise<PageImage[]> {
  const ops = await page.getOperatorList();
  const { OPS } = pdfjs;
  const found: PageImage[] = [];
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: Matrix[] = [];

  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i] as unknown;
    if (fn === OPS.save) stack.push([...ctm] as Matrix);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform && Array.isArray(args))
      ctm = multiply(ctm, args as Matrix);
    else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageMaskXObject
    ) {
      const [a, b, c, d, e, f] = ctm;
      const xs = [e, e + a, e + c, e + a + c];
      const ys = [f, f + b, f + d, f + b + d];
      const rect: Rect = {
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys),
      };
      const tiny = rect.w < 24 || rect.h < 24 || (rect.w < 100 && rect.h < 60); // ikony marginesu, logo, naklejki
      const background = rect.w * rect.h > size.w * size.h * 0.85;
      if (!tiny && !background) found.push({ page: pageNumber, rect });
    }
  });
  return found;
}

/** Tekst (linie bez nagłówków/stopek), rysunki i rozmiary stron. */
export async function readPdf(
  data: Uint8Array,
): Promise<PdfContent & { removedRepeated: number }> {
  const { pdfjs, doc } = await openPdf(data);
  const allLines: PdfContent["lines"] = [];
  const allItems: PdfContent["items"] = [];
  const images: PageImage[] = [];
  const pageSizes: PdfContent["pageSizes"] = [];

  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 1 });
    const size = { w: view.width, h: view.height };
    pageSizes.push(size);

    const text = await page.getTextContent();
    const items: TextItem[] = [];
    for (const item of text.items) {
      if (!("str" in item)) continue;
      items.push({
        str: item.str,
        x: item.transform[4]!,
        y: item.transform[5]!,
        width: item.width,
        height: item.height,
      });
    }
    allLines.push(...groupLines(items, n));
    allItems.push(...items.map((i) => ({ ...i, page: n })));
    images.push(...(await pageImages(pdfjs, page, n, size)));
  }
  const stripped = stripRepeated(allLines, doc.numPages);
  return {
    pages: doc.numPages,
    lines: stripped.lines,
    items: allItems,
    images,
    pageSizes,
    removedRepeated: stripped.removed,
  };
}

/** Renderuje stronę i wycina prostokąt (współrzędne PDF) do PNG. */
export async function renderCrop(
  opened: OpenedPdf,
  pageNumber: number,
  rect: Rect,
  scale = 2,
): Promise<Uint8Array> {
  const page = await opened.doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvas: canvas as unknown as HTMLCanvasElement,
    canvasContext: context as unknown as CanvasRenderingContext2D,
    viewport,
  }).promise;

  const pad = 6;
  const sx = Math.max(0, (rect.x - pad) * scale);
  const sy = Math.max(0, viewport.height - (rect.y + rect.h + pad) * scale);
  const sw = Math.min(viewport.width - sx, (rect.w + pad * 2) * scale);
  const sh = Math.min(viewport.height - sy, (rect.h + pad * 2) * scale);
  const out = createCanvas(Math.max(1, Math.round(sw)), Math.max(1, Math.round(sh)));
  out.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return new Uint8Array(out.toBuffer("image/png"));
}
