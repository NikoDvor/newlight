import type { GuideEntry } from "./types";

export const cleanPath = (url: string) => (url.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/");

/** The guide entry for a path: exact first, then a "/x/*" pattern (one segment). */
export function entryFor(path: string, catalog: GuideEntry[]): GuideEntry | null {
  const p = cleanPath(path);
  const exact = catalog.find((e) => e.paths.includes(p));
  if (exact) return exact;
  return catalog.find((e) => e.paths.some((x) => x.endsWith("/*") && p.startsWith(x.slice(0, -1)) && !p.slice(x.length - 1).includes("/"))) || null;
}
