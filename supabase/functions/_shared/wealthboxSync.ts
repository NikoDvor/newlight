// Runs one firm's Wealthbox sync and records the result (firm-crm-connect "sync" and the nightly firm-crm-feed-sync).
import { wbFetchAll, wbRows } from "./wealthboxRules.ts";

export async function syncWealthbox(sb: any, conn: { client_id: string; token: string }) {
  let status = "ok", counts: Record<string, number> = {};
  try {
    const rows = wbRows(await wbFetchAll(conn.token));
    const { data, error } = await sb.rpc("firm_crm_feed_apply", { p_client_id: conn.client_id, p_source: "wealthbox", p_rows: rows, p_kind: null });
    if (error) throw new Error(error.message);
    counts = data || {};
  } catch (e) { status = String((e as Error)?.message || e).slice(0, 300); }
  await sb.from("firm_crm_connections").update({ last_sync_at: new Date().toISOString(), last_status: status, last_counts: counts }).eq("client_id", conn.client_id).eq("provider", "wealthbox");
  return { status, counts };
}

