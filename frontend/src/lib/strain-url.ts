/** Link to a strain page. Prefers the readable slug the API sends
 *  (/strain/amnesia-haze) and falls back to the numeric id, which the
 *  strain page still accepts and rewrites to the slug once it loads. */
export function strainHref(
  id: number | string,
  slug?: string | null,
  hash?: string,
): string {
  return `/strain/${slug || id}${hash ? `#${hash}` : ""}`;
}
