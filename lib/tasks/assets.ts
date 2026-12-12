export const TASK_ASSETS_BUCKET = "task-assets";

/**
 * Adres obrazka do zadania. `url` w content.assets to albo pełny adres http(s),
 * albo ścieżka w publicznym buckecie Supabase Storage `task-assets`
 * (np. "matematyka-pp/wykres-1.svg"). Zwraca null dla niebezpiecznych ścieżek.
 */
export function resolveAssetUrl(url: string, supabaseUrl: string): string | null {
  if (/^https?:\/\//i.test(url)) return url;
  if (
    url.startsWith("/") ||
    url.includes("..") ||
    url.includes("\\") ||
    /^[a-z]+:/i.test(url)
  )
    return null;
  const base = supabaseUrl.replace(/\/+$/, "");
  const path = url.split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${TASK_ASSETS_BUCKET}/${path}`;
}
