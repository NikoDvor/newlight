// Pulls people and company names from a connected Loxo account into firm_crm_names (Dec 29 2026). Read-only.
// Dec 30 2026 (deep scan): companies first (smaller list, used for hiring-firm matches), and each run picks up where the
// last one stopped (cursor saved in firm_crm_connections.config.loxo_cursor), so a big Loxo account finishes over a few
// nights instead of re-reading the first pages forever. A finished pass starts again from the top next run.
import { companyRow, loxoBase, pageItems, personRow } from "./loxoRules.ts";

type Kind = "companies" | "people";
export async function syncLoxoNames(sb: any, conn: { client_id: string; token: string; config?: any }, limits = { pages: 200, ms: 50_000 }) {
  const started = Date.now();
  const base = loxoBase(conn.config?.domain, conn.config?.agency_slug);
  const counts: Record<string, number> = { people: 0, companies: 0 };
  const cursor: Partial<Record<Kind, string | null>> = { ...(conn.config?.loxo_cursor || {}) };
  const done: Partial<Record<Kind, boolean>> = {};
  let status = "ok";
  for (const kind of ["companies", "people"] as Kind[]) {
    let scroll: string | null = cursor[kind] || null;
    let retried = false;
    for (let page = 0; page < limits.pages && Date.now() - started < limits.ms; page++) {
      const url = `${base}/${kind}?per_page=100${scroll ? `&scroll_id=${encodeURIComponent(scroll)}` : ""}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${conn.token}`, accept: "application/json" } });
      if (!res.ok) {
        // An old cursor can expire: start that list over once.
        if (scroll && !retried && res.status >= 400 && res.status < 500) { scroll = null; retried = true; page--; continue; }
        status = `loxo ${kind} ${res.status}`; break;
      }
      const body = await res.json().catch(() => ({}));
      const rows = pageItems(body, kind)
        .map((item: any) => (kind === "people" ? personRow(item) : companyRow(item)))
        .filter(Boolean)
        .map((r: any) => ({ ...r, client_id: conn.client_id, provider: "loxo", synced_at: new Date().toISOString() }));
      if (rows.length) {
        const { error } = await sb.from("firm_crm_names").upsert(rows, { onConflict: "client_id,provider,kind,external_id" });
        if (error) { status = error.message; break; }
        counts[kind] += rows.length;
      }
      const next = body?.scroll_id ?? null;
      if (!rows.length || !next || next === scroll) { done[kind] = true; scroll = null; break; }
      scroll = String(next);
    }
    cursor[kind] = done[kind] ? null : scroll;
  }
  if (Date.now() - started >= limits.ms) status = status === "ok" ? "partial (time limit; continues next run)" : status;
  await sb.from("firm_crm_connections").update({ last_sync_at: new Date().toISOString(), last_status: status, last_counts: counts, config: { ...(conn.config || {}), loxo_cursor: cursor } })
    .eq("client_id", conn.client_id).eq("provider", "loxo");
  return { status, counts };
}
