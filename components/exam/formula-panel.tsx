/** Karta wzorów CKE jako obraz lub PDF (plik w buckecie task-assets). */
export function FormulaSheet({ url }: { url: string }) {
  const isPdf = /\.pdf($|\?)/i.test(url);
  return isPdf ? (
    <iframe
      src={url}
      title="Karta wzorów"
      className="h-[70vh] w-full rounded-lg border bg-white"
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Karta wzorów"
      className="h-auto w-full rounded-lg border bg-white"
    />
  );
}
