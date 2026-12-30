// Pulls people and company names from a connected Loxo account into firm_crm_names (Dec 29 2026). Read-only.
import { companyRow, loxoBase, pageItems, personRow } from "./loxoRules.ts";

export async function syncLoxoNames(sb: any, conn: { client_id: string; token: string; config?: any }, limits = { pages: 200, ms: 50_000 }) {
  const started = Date.now();
  const base = loxoBase(conn.config?.domain, conn.config?.agency_slug);
  const counts: Record<string, number> = { people: 0, companies: 0 };
  let status = "ok";
  for (const kind of ["people", "companies"] as const) {
    let scroll: string | null = null;
    for (let page = 0; page < limits.pages && Date.now() - started < limits.ms; page++) {
      const url = `${base}/${kind}?per_page=100${scroll ? `&scroll_id=${encodeURIComponent(scroll)}` : ""}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${conn.token}`, accept: "application/json" } });
      if (!res.ok) { status = `loxo ${kind} ${res.status}`; break; }
      const body = await res.json().catch(() => ({}));
      const rows = pageItems(body, kind).map(kind === "people" ? personRow : companyRow).filter(Boolean)
        .map((r: any) => ({ ...r, client_id: conn.client_id, provider: "loxo", synced_at: new Date().toISOString() }));
      if (rows.length) {
        const { error } = await sb.from("firm_crm_names").upsert(rows, { onConflict: "client_id,provider,kind,external_id" });
        if (error) { status = error.message; break; }
        counts[kind] += rows.length;
      }
      const next = body?.scroll_id ?? null;
      if (!rows.length || !next || next === scroll) break;
      scroll = String(next);
    }
  }
  if (Date.now() - started >= limits.ms) status = status === "ok" ? "partial (time limit; continues next run)" : status;
  await sb.from("firm_crm_connections").update({ last_sync_at: new Date().toISOString(), last_status: status, last_counts: counts })
    .eq("client_id", conn.client_id).eq("provider", "loxo");
  return { status, counts };
}
