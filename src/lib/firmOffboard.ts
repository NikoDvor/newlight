// Firm offboarding (Dec 16 2026): export everything a firm put into its account (one spreadsheet, a tab per
// table), and end its access (admin_offboard_firm: team removed, logins revoked, firm archived; records kept for
// the retention period because compliance records can't be destroyed on request).
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";

export const EXPORT_TABLES: { t: string; label: string }[] = [
  { t: "firm_households", label: "Clients" }, { t: "firm_household_members", label: "Client people" }, { t: "firm_holdings", label: "Accounts" },
  { t: "firm_nl_bdr_leads", label: "Leads" }, { t: "firm_lead_pool", label: "Lead pool" }, { t: "firm_crm_deals", label: "Deals" },
  { t: "firm_bdr_calendar_events", label: "Meetings" }, { t: "firm_bdr_meeting_outcomes", label: "Meeting outcomes" },
  { t: "firm_nl_bdr_dial_log", label: "Calls" }, { t: "firm_crm_tasks", label: "Tasks" }, { t: "firm_marketing_approvals", label: "Approvals" },
  { t: "firm_team_members", label: "Team" }, { t: "firm_dnc", label: "Do not call" }, { t: "firm_referrals", label: "Referrals" },
  { t: "firm_form_submissions", label: "Form submissions" }, { t: "firm_vault_items", label: "Documents list" },
  { t: "firm_compliance_settings", label: "Compliance settings" },
];

/** Excel cells hold at most 32,767 characters; objects become JSON. */
export function cell(v: unknown): string | number | boolean | null {
  if (v == null) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 32000 ? `${s.slice(0, 32000)}…` : s;
}

export async function exportFirmData(clientId: string, name: string): Promise<{ rows: number; tables: number }> {
  const db = supabase as any;
  const wb = XLSX.utils.book_new();
  let rows = 0, tables = 0;
  for (const { t, label } of EXPORT_TABLES) {
    const all: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(t).select("*").eq("client_id", clientId).range(from, from + 999);
      if (error) throw new Error(`${label}: ${error.message}`);
      all.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    if (!all.length) continue;
    const sheet = XLSX.utils.json_to_sheet(all.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cell(v)]))));
    XLSX.utils.book_append_sheet(wb, sheet, label.slice(0, 31));
    rows += all.length; tables += 1;
  }
  if (!tables) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["No data yet"]]), "Empty");
  const safe = name.replace(/[^A-Za-z0-9 _-]+/g, "").trim() || "firm";
  XLSX.writeFile(wb, `${safe} data export ${new Date().toISOString().slice(0, 10)}.xlsx`);
  return { rows, tables };
}

export async function offboardFirm(clientId: string, reason: string) {
  const { data, error } = await (supabase as any).rpc("admin_offboard_firm", { p_client_id: clientId, p_reason: reason });
  if (error) throw new Error(error.message);
  return data as { members_removed: number; logins_removed: number };
}
