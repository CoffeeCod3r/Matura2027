/**
 * Minimalny generator PDF do testów (tylko ASCII, czcionka Helvetica).
 * Strona = lista linii tekstu oraz opcjonalne obrazki RGB.
 */
export type TestPage = {
  lines: { text: string; x?: number; y: number; size?: number }[];
  images?: {
    x: number;
    y: number;
    w: number;
    h: number;
    rgb: [number, number, number];
  }[];
};

const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export function makePdf(
  pages: TestPage[],
  size: { w: number; h: number } = { w: 595, h: 842 },
): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body) && objects.length;

  const catalog = add("");
  const pagesObj = add("");
  const font = add(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  );

  const pageIds: number[] = [];
  for (const page of pages) {
    const xobjects: string[] = [];
    let content = "";
    (page.images ?? []).forEach((img, i) => {
      const px = 4;
      const hex =
        Array.from({ length: px * px }, () =>
          img.rgb.map((c) => c.toString(16).padStart(2, "0")).join(""),
        ).join("") + ">";
      const id = add(
        `<< /Type /XObject /Subtype /Image /Width ${px} /Height ${px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${hex.length} >>\nstream\n${hex}\nendstream`,
      );
      xobjects.push(`/Im${i} ${id} 0 R`);
      content += `q ${img.w} 0 0 ${img.h} ${img.x} ${img.y} cm /Im${i} Do Q\n`;
    });
    for (const line of page.lines) {
      content += `BT /F1 ${line.size ?? 11} Tf ${line.x ?? 50} ${line.y} Td (${esc(line.text)}) Tj ET\n`;
    }
    const stream = add(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    const pageId = add(
      `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${size.w} ${size.h}] /Resources << /Font << /F1 ${font} 0 R >>${
        xobjects.length ? ` /XObject << ${xobjects.join(" ")} >>` : ""
      } >> /Contents ${stream} 0 R >>`,
    );
    pageIds.push(pageId);
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objects[pagesObj - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}
