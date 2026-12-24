// Wealthbox sync (Dec 23 2026, Niko). A firm manager pastes a Wealthbox personal API access token (Wealthbox →
// Settings → API Access); it's kept service-side only (firm_crm_connections) and the client book is read nightly.
// One household per Wealthbox household (members fold in), people without one become their own. Read-only: nothing
// is written back to Wealthbox. Pure; tested in src/test/wealthboxRules.test.ts.
import type { FeedRow } from "./crmFeedRules.ts";

export const WB_API = "https://api.crmworkspace.com/v1";

const first = (a: any[] | null | undefined, key = "address") => {
  const list = Array.isArray(a) ? a : [];
  return String((list.find((x) => x?.principal) || list[0] || {})[key] || "").trim() || null;
};

export function wbStatus(t: string | null | undefined): string {
  const s = String(t || "").toLowerCase();
  if (s === "client") return "client";
  if (s === "past client") return "former";
  return "prospect";
}

/** Wealthbox contacts → book rows (households merged, vendors skipped). */
export function wbRows(contacts: any[]): FeedRow[] {
  const out = new Map<string, FeedRow>();
  for (const c of contacts || []) {
    if (String(c?.contact_type || "").toLowerCase() === "vendor") continue;
    const person = [c?.first_name, c?.last_name].filter(Boolean).join(" ").trim();
    const hh = c?.household?.id ? c.household : null;
    const key = hh ? `hh:${hh.id}` : c?.type === "Household" ? `hh:${c.id}` : `c:${c?.id}`;
    const name = String(hh?.name || c?.name || person || "").trim();
    if (!name || !c?.id) continue;
    const addr = (Array.isArray(c.street_addresses) ? c.street_addresses : []).find((x: any) => x?.principal) || (c.street_addresses || [])[0] || {};
    const prev = out.get(key);
    const row: FeedRow = {
      name, email: first(c.email_addresses)?.toLowerCase() || null, phone: first(c.phone_numbers), city: addr.city || null, state: addr.state || null,
      status: wbStatus(c.contact_type), value_amount: null, external_id: key, notes: null,
    };
    // A household keeps the first non-empty details and the strongest status (client > former > prospect).
    if (!prev) out.set(key, row);
    else out.set(key, {
      ...prev, email: prev.email || row.email, phone: prev.phone || row.phone, city: prev.city || row.city, state: prev.state || row.state,
      status: [prev.status, row.status].includes("client") ? "client" : [prev.status, row.status].includes("former") ? "former" : "prospect",
    });
  }
  return [...out.values()];
}

/** Every contact, page by page (100 a page, at most 100 pages). */
export async function wbFetchAll(token: string, fetcher: typeof fetch = fetch): Promise<any[]> {
  const all: any[] = [];
  for (let page = 1; page <= 100; page++) {
    const r = await fetcher(`${WB_API}/contacts?per_page=100&page=${page}`, { headers: { ACCESS_TOKEN: token } });
    if (r.status === 401) throw new Error("Wealthbox refused the token. Create a new one in Wealthbox → Settings → API Access.");
    if (!r.ok) throw new Error(`Wealthbox answered ${r.status}`);
    const d = await r.json();
    const list = d?.contacts || [];
    all.push(...list);
    if (list.length < 100) break;
  }
  return all;
}
