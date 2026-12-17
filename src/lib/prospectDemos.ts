// Prospect demo accounts (Dec 17 2026): how each one is sorted on the Prospect demos list, and which are clutter.
// Pure, tested in src/test/prospectDemos.test.ts. Rows come from the prospect_demo_list() database function.

export interface DemoRow {
  client_id: string;
  business_name: string;
  firm_type: string | null;
  created_at: string;
  lead_id: string | null;
  rep_id: string | null;
  rep_name: string | null;
  /** nl_lead_sales_state: won / active / dead / none */
  lead_state: string | null;
  released: boolean;
  next_meeting: string | null;
  last_meeting: string | null;
  paid: boolean;
}

export type DemoStatus = "ready" | "upcoming" | "met" | "quiet" | "cleanup";

export const DEMO_STATUS: Record<DemoStatus, { label: string; note: string; tone: "green" | "blue" | "white" | "amber" | "red" }> = {
  ready: { label: "Paid · run Activation Meeting (4)", note: "They paid and signed. Activation Meeting (4) turns this demo into their account.", tone: "green" },
  upcoming: { label: "Meeting coming up", note: "Keep: the salesman shows it on the next call.", tone: "blue" },
  met: { label: "Met · following up", note: "Keep while the deal is open.", tone: "white" },
  quiet: { label: "Gone quiet", note: "No meeting on the calendar for a while. Delete it if the deal is cold.", tone: "amber" },
  cleanup: { label: "Lead lost or released", note: "Nobody needs this demo. Safe to delete.", tone: "red" },
};

/** Days with no meeting on the calendar after which an open deal's demo counts as quiet. */
export const QUIET_DAYS = 21;

export function demoStatus(d: DemoRow, now = Date.now()): DemoStatus {
  if (d.paid) return "ready";
  if (d.released || !d.lead_id || d.lead_state === "dead") return "cleanup";
  if (d.next_meeting && new Date(d.next_meeting).getTime() > now) return "upcoming";
  const last = d.last_meeting ? new Date(d.last_meeting).getTime() : new Date(d.created_at).getTime();
  if (now - last > QUIET_DAYS * 86400000) return "quiet";
  return "met";
}

/** Only these can be deleted: a paid prospect's demo is about to become their account. */
export const deletable = (d: DemoRow, now = Date.now()) => demoStatus(d, now) !== "ready";

export type DemoFilter = "all" | DemoStatus;
export type DemoSort = "newest" | "oldest" | "meeting" | "name";

export function organizeDemos(rows: DemoRow[], o: { q?: string; filter?: DemoFilter; rep?: string | "all"; sort?: DemoSort }, now = Date.now()): DemoRow[] {
  const q = (o.q || "").trim().toLowerCase();
  const out = rows.filter((d) =>
    (!q || d.business_name.toLowerCase().includes(q) || (d.rep_name || "").toLowerCase().includes(q))
    && (!o.filter || o.filter === "all" || demoStatus(d, now) === o.filter)
    && (!o.rep || o.rep === "all" || (d.rep_id || "none") === o.rep));
  const t = (s: string | null) => (s ? new Date(s).getTime() : Number.POSITIVE_INFINITY);
  const sort = o.sort || "newest";
  return out.sort((a, b) =>
    sort === "name" ? a.business_name.localeCompare(b.business_name)
    : sort === "oldest" ? a.created_at.localeCompare(b.created_at)
    : sort === "meeting" ? t(a.next_meeting) - t(b.next_meeting) || b.created_at.localeCompare(a.created_at)
    : b.created_at.localeCompare(a.created_at));
}

export function countByStatus(rows: DemoRow[], now = Date.now()): Record<DemoFilter, number> {
  const c: Record<DemoFilter, number> = { all: rows.length, ready: 0, upcoming: 0, met: 0, quiet: 0, cleanup: 0 };
  for (const d of rows) c[demoStatus(d, now)]++;
  return c;
}
