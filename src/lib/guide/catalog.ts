import type { GuideEntry, Portal } from "./types";
import { SHARED } from "./catalogShared";
import { ADMIN } from "./catalogAdmin";
import { SALES } from "./catalogSales";
import { FIRM } from "./catalogFirm";

/** Every guide entry a portal can use. Exact paths win over "/x/*" patterns (entryFor). */
export function catalogFor(portal: Portal): GuideEntry[] {
  if (portal === "admin") return [...ADMIN, ...SHARED];
  if (portal === "employee") return [...SALES, ...ADMIN.filter((e) => e.paths.some((p) => p.startsWith("/employee"))), ...SHARED];
  return [...FIRM, ...SHARED];
}
export const ALL_ENTRIES: GuideEntry[] = [...ADMIN, ...SALES, ...FIRM, ...SHARED];
