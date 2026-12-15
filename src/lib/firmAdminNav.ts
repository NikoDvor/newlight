// Firm accounts reuse NewLight's admin sidebar (Dec 15 2026): same groups and order, trimmed to the firm's
// package (steps from Form 4) and worded for its firm type. Pure; tested in src/test/firmAdminNav.test.ts.
import type { NavGroup, NavItem } from "@/components/AdminSidebar";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { firmWords } from "@/lib/firmWorkspace";
import { PACKAGES, type FirmTypeKey } from "@/lib/subAccountPlan";

/** Which package steps open each admin module. "all" = every package; null = NewLight only, never in a firm. */
type Access = "all" | number[] | null;
const MODULE_ACCESS: Record<string, Access> = {
  "": "all",                        // AI Insights
  statistics: "all",
  branding: "all",
  settings: "all",
  growth: [1, 2],                   // Growth Systems
  "sales-pipeline": [3],            // Deals
  "lead-organization": [3],
  "outreach-stats": [3],
  "meeting-vault": [3],
  "won-clients": [3],
  "staff-calendars": [3],
  salesmen: [3],
  "salesmen-performance": [3],
  team: [3],
  recordings: [3],
  // NewLight's own business: never in a firm account.
  billing: null, clients: null, "firm-activation": null, "packages-pricing": null,
  contractors: null, commissions: null, "legal-vault": null,
};
/** Detail pages open with their parent module. */
const PARENT: Record<string, string> = { pipeline: "", deals: "sales-pipeline", meetings: "meeting-vault" };

/** Steps a firm has: Form 4's active_steps, else its package's steps, else all three. */
export function firmSteps(activeSteps: number[] | null | undefined, servicePackage: string | null | undefined): number[] {
  if (activeSteps && activeSteps.length) return [...activeSteps].sort();
  return PACKAGES.find((p) => p.k === servicePackage)?.steps ?? [1, 2, 3];
}

/** Admin path ("/admin/x/y" or "/firm/x/y") → is it in this firm's package? */
export function moduleAllowed(path: string, steps: number[]): boolean {
  const parts = path.replace(/^\/(admin|firm)\/?/, "").split(/[/?#]/);
  let key = parts[0] || "";
  if (key === "outreach") {
    const m = OUTREACH_MODULES.find((x) => x.slug === parts[1]);
    if (!m) return steps.includes(1) || steps.includes(2);
    return steps.includes(m.step === "Step One" ? 1 : 2);
  }
  if (key in PARENT) key = PARENT[key];
  const access = MODULE_ACCESS[key];
  if (access === undefined || access === null) return false;
  return access === "all" || access.some((s) => steps.includes(s));
}

/** Marketing pages (Growth Systems, Outreach) talk about the business being marketed: for a firm, itself. */
export const isMarketingPath = (path: string) => /^\/(admin|firm)\/(growth|outreach)(\/|$)/.test(path);

/** NewLight's admin wording → the firm's. Used on sidebar text and page headers. */
export function firmText(text: string, firmType: FirmTypeKey, firmName: string, marketing = false): string {
  const w = firmWords(firmType);
  const clients = w.clients.toLowerCase();
  const client = w.client.toLowerCase();
  const t = marketing
    ? text
      .replace(/\bfor every client\b/gi, "for your firm")
      .replace(/\b(Each|Every) client's\b/g, "Your firm's").replace(/\b(each|every) client's\b/g, "your firm's")
      .replace(/\b(Each|Every) client\b/g, "Your firm").replace(/\b(each|every) client\b/g, "your firm")
    : text;
  return t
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

/** Item text written for firms where a word swap isn't enough. */
function itemText(key: string, firmType: FirmTypeKey): { title?: string; description?: string } | undefined {
  const w = firmWords(firmType);
  const client = w.client.toLowerCase();
  const holdings = w.holdings.toLowerCase();
  const map: Record<string, { title?: string; description?: string }> = {
    "": { description: "Your day: the live pipeline belt, what's late and who's on it. Dashboard and AI Growth Advisor tabs." },
    growth: { description: "Your Website, SEO / AI Visibility, Ads, LinkedIn and Results in one place." },
    "sales-pipeline": { title: "Prospects", description: `Every prospect from first call to ${client} won, by salesman — flagged ones first.` },
    "won-clients": { title: w.clients, description: `Every ${client}'s file: people, ${holdings}, meetings, signed documents and contact history.` },
    salesmen: { description: "One file per salesman: numbers, recordings and training." },
    team: { title: "Team & Access", description: "Roles and invites for your firm: owner, compliance, salesmen, staff." },
    branding: { description: "Your firm's logo, colors and app name." },
  };
  return map[key];
}

const toFirm = (url: string) => "/firm" + url.slice("/admin".length);

/** The firm's sidebar: admin groups, filtered to the package, re-pointed to /firm, re-worded. */
export function firmNavGroups(adminGroups: NavGroup[], steps: number[], firmType: FirmTypeKey, firmName: string): NavGroup[] {
  const fix = (item: NavItem): NavItem | null => {
    if (!item.url.startsWith("/admin") || !moduleAllowed(item.url, steps)) return null;
    const key = item.url.replace(/^\/admin\/?/, "");
    const o = itemText(key, firmType);
    return {
      ...item,
      url: toFirm(item.url),
      title: o?.title ?? firmText(item.title, firmType, firmName, isMarketingPath(item.url)),
      description: o?.description ?? firmText(item.description, firmType, firmName, isMarketingPath(item.url)),
    };
  };
  const keep = (items: NavItem[]) => items.map(fix).filter((x): x is NavItem => !!x);
  const out: NavGroup[] = [];
  for (const g of adminGroups) {
    const label = g.label === "System" ? "Firm" : firmText(g.label, firmType, firmName);
    if (g.sections) {
      const sections = g.sections.map((s) => ({ label: s.label, items: keep(s.items) })).filter((s) => s.items.length);
      if (sections.length) out.push({ ...g, label, sections, items: sections.flatMap((s) => s.items) });
    } else {
      const items = keep(g.items);
      if (items.length) out.push({ ...g, label, items });
    }
  }
  return out;
}
