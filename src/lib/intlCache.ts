/**
 * Cached date formatters (Dec 28 2026 deep scan). Creating an Intl.DateTimeFormat is slow; pages that format
 * thousands of dates (Lead Organization re-renders every second) froze the browser for 10–50 s creating new ones.
 */
const cache = new Map<string, Intl.DateTimeFormat>();
export function dtf(locale: string | undefined, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ""}|${JSON.stringify(opts)}`;
  let f = cache.get(key);
  if (!f) { f = new Intl.DateTimeFormat(locale, opts); cache.set(key, f); }
  return f;
}
