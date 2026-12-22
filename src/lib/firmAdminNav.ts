// Firm accounts reuse NewLight's admin sidebar component (Dec 15 2026). Which modules a firm gets lives in
// src/lib/firmModules.ts; this file turns that into sidebar groups and swaps admin wording for the firm's.
// Pure; tested in src/test/firmAdminNav.test.ts.
import type { NavGroup } from "@/components/AdminSidebar";
import { firmWords, repWords, withRepWords } from "@/lib/firmWorkspace";
import { PACKAGES, type FirmTypeKey } from "@/lib/subAccountPlan";
import { firmNav, pathAllowed } from "@/lib/firmModules";
import { getAccountScope } from "@/lib/accountScope";
import { demoLocked } from "@/lib/demoPackage";
import type { PackageKey } from "@/lib/packages";

/** firmText when a firm account is open; unchanged for NewLight. */
export const scopedText = (text: string) => { const s = getAccountScope(); return s ? firmText(text, s.firmType, s.name) : text; };

/** Steps a firm has: Activation Meeting (4)'s active_steps, else its package's steps, else all three. */
export function firmSteps(activeSteps: number[] | null | undefined, servicePackage: string | null | undefined): number[] {
  if (activeSteps && activeSteps.length) return [...activeSteps].sort();
  return PACKAGES.find((p) => p.k === servicePackage)?.steps ?? [1, 2, 3];
}

/** Admin or firm path → can this firm (package, optionally one position) open it? See src/lib/firmModules.ts. */
export function moduleAllowed(path: string, steps: number[], firmType: FirmTypeKey = "ria", position?: string | null, sells = false): boolean {
  return pathAllowed(path, firmType, steps, position, sells);
}

/** Marketing pages (Growth Systems, Outreach) talk about the business being marketed: for a firm, itself. */
export const isMarketingPath = (path: string) => /^\/(admin|firm)\/(growth|outreach|get-found)(\/|$)/.test(path);

/** NewLight's admin wording → the firm's. Used on sidebar text and page headers. */
export function firmText(text: string, firmType: FirmTypeKey, firmName: string, marketing = false): string {
  if (firmType === "agency") return text; // NewLight Account: NewLight's own words
  const fw = firmWords(firmType);
  // Admin pages talk about the clients NewLight's sales side wins; for a recruiter those are hiring firms, not candidates.
  const w = { ...fw, clients: fw.won || fw.clients, client: fw.wonOne || fw.client };
  const clients = w.clients.toLowerCase();
  const client = w.client.toLowerCase();
  const t = marketing
    ? text
      .replace(/\bfor every client\b/gi, "for your firm")
      .replace(/\b(Each|Every) client's\b/g, "Your firm's").replace(/\b(each|every) client's\b/g, "your firm's")
      .replace(/\b(Each|Every) client\b/g, "Your firm").replace(/\b(each|every) client\b/g, "your firm")
    : text;
  return withRepWords(t, repWords(firmType))
    // NewLight's form names (Dec 17 2026: Discovery Meeting (1), Onboarding Prep (2), Pay & Sign (3), Activation Meeting (4)).
    .replace(/\s*\(Form [1-4]\)/g, "")
    .replace(/\s*·\s*(Discovery Meeting \(1\)|Onboarding Prep \(2\)|Pay & Sign \(3\)|Activation Meeting \(4\))/g, "")
    .replace(/\bDiscovery Meeting \(1\) booked/g, "First meeting booked")
    .replace(/\bOnboarding Prep \(2\) done/g, "Second meeting done")
    .replace(/\bNewLight's\b/g, `${firmName}'s`)
    .replace(/\bNewLight\b/g, firmName)
    .replace(/\bWon Clients\b/g, w.clients)
    .replace(/\bClients\b/g, w.clients)
    .replace(/\bclients\b/g, clients)
    .replace(/\bClient\b/g, w.client)
    .replace(/\bclient\b/g, client)
    .replace(/\bDeals\b/g, "Prospects")
    .replace(/\bdeals\b/g, "prospects")
    .replace(/\bDeal\b/g, "Prospect")
    .replace(/\bdeal\b/g, "prospect");
}

/** The firm's sidebar groups for AdminSidebar: package-trimmed, optionally previewed as one position.
 *  lockPkg (Dec 18 2026): a demo shown as a smaller package keeps every module but marks the ones it lacks as locked. */
export function firmNavGroups(firmType: FirmTypeKey, steps: number[], position?: string | null, lockPkg?: PackageKey | null, sells = false): NavGroup[] {
  const rw = repWords(firmType);
  return firmNav(firmType, steps, position, sells).map((g) => {
    const item = (m: (typeof g.modules)[number]) => ({ title: withRepWords(m.title, rw), description: withRepWords(m.description, rw), url: m.path ? `/firm/${m.path}` : "/firm", icon: m.icon, ...(lockPkg && demoLocked(m.steps, lockPkg) ? { locked: true } : {}) });
    const items = g.modules.map(item);
    const names = [...new Set(g.modules.map((m) => m.section).filter(Boolean))] as string[];
    const sections = names.length ? names.map((label) => ({ label, items: g.modules.filter((m) => m.section === label).map(item) })) : undefined;
    return { label: g.label, ungrouped: g.ungrouped, items, ...(sections ? { sections } : {}) };
  });
}
