import { supabase } from "@/integrations/supabase/client";

/**
 * Meeting Vault (admin only): every NewLight sales meeting ever — all statuses, all salesmen (removed ones too),
 * released/dead leads included. Rules here are pure (tested in src/test/meetingVault.test.ts); loaders are below them.
 */
export const NL_INTERNAL = "00000000-0000-0000-0000-0000000000ff";
export type VaultType = "discovery" | "closing" | "onboarding" | "manual";
export const VAULT_TYPES: { key: VaultType; label: string }[] = [
  { key: "discovery", label: "Discovery" }, { key: "closing", label: "Closing" },
  { key: "onboarding", label: "Onboarding" }, { key: "manual", label: "Manual / other" },
];
export type VaultOutcome = "won" | "lost" | "another_meeting" | "held" | "no_show" | "rescheduled" | "cancelled" | "upcoming" | "not_logged";
export const VAULT_OUTCOMES: { key: VaultOutcome; label: string }[] = [
  { key: "won", label: "Won / moved on" }, { key: "lost", label: "Lost" }, { key: "another_meeting", label: "Needs another meeting" },
  { key: "held", label: "Held, no result" }, { key: "no_show", label: "No-show" }, { key: "rescheduled", label: "Rescheduled" },
  { key: "cancelled", label: "Cancelled" }, { key: "upcoming", label: "Upcoming" }, { key: "not_logged", label: "No outcome logged" },
];
export const outcomeLabel = (k: VaultOutcome) => VAULT_OUTCOMES.find((o) => o.key === k)?.label || k;

export interface VaultRow {
  id: string; starts_at: string; ends_at: string | null; created_at: string;
  firm: string; person: string; email: string; phone: string; state: string;
  rep_id: string | null; rep: string; type: VaultType; kind: string | null; source: string | null;
  attendance: string; outcome: VaultOutcome; lost_reason: string | null; outcome_notes: string | null;
  lead_id: string | null; lead_released: boolean; lead_stage: string | null;
  zoom_meeting_id: string | null; zoom_join_url: string | null; has_recording: boolean;
  amount: number | null; reschedules: number;
}

const SALES_KINDS = ["discovery", "closing", "onboarding"];
const PROSPECT_SOURCES = ["manual", "booking_form", "round_robin", "external_booking", "extra_meeting", "closing_meeting", "onboarding_meeting"];

/** A sales meeting with a prospect: never a dialer call-log entry, an internal recurring meeting or a client service meeting. */
export function isVaultMeeting(e: { meeting_kind?: string | null; source?: string | null; lead_id?: string | null; metadata?: any }): boolean {
  if (e.meeting_kind && SALES_KINDS.includes(e.meeting_kind)) return true;
  if (e.meeting_kind) return false; // service / check-in belong to the client's file
  if (!PROSPECT_SOURCES.includes(String(e.source || ""))) return false;
  const m = e.metadata || {};
  return !!(e.lead_id || m.email || m.phone || m.customer_name || m.business_name);
}

export function vaultType(e: { meeting_kind?: string | null }): VaultType {
  return SALES_KINDS.includes(String(e.meeting_kind)) ? (e.meeting_kind as VaultType) : "manual";
}

/** One outcome per meeting: the logged result wins, then how the meeting ended, then whether it is still ahead. */
export function vaultOutcome(e: { attendance?: string | null; starts_at: string }, o: { result?: string | null; attendance?: string | null } | null, now = Date.now()): VaultOutcome {
  const att = e.attendance || "pending";
  if (att === "cancelled") return "cancelled";
  if (att === "rescheduled") return "rescheduled";
  if (o?.result === "won") return "won";
  if (o?.result === "lost") return "lost";
  if (att === "no_show" || o?.attendance === "no_show") return "no_show"; // a no-show stays a no-show even when a new time was picked
  if (o?.result === "rescheduled") return "rescheduled";
  if (o?.result === "another_meeting") return "another_meeting";
  if (att === "attended" || o?.attendance === "attended") return "held";
  return Date.parse(e.starts_at) > now ? "upcoming" : "not_logged";
}

export interface VaultFilter { q?: string; from?: string; to?: string; rep?: string; type?: string; outcome?: string; state?: string }
const digits = (s: string) => s.replace(/\D/g, "");

/** from / to are calendar dates (YYYY-MM-DD), inclusive, in the viewer's time. */
export function filterVault(rows: VaultRow[], f: VaultFilter): VaultRow[] {
  const q = (f.q || "").trim().toLowerCase();
  const qd = digits(q);
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  const to = f.to ? new Date(`${f.to}T23:59:59.999`).getTime() : null;
  return rows.filter((r) => {
    const t = Date.parse(r.starts_at);
    if (from != null && t < from) return false;
    if (to != null && t > to) return false;
    if (f.rep && f.rep !== "all" && r.rep_id !== f.rep) return false;
    if (f.type && f.type !== "all" && r.type !== f.type) return false;
    if (f.outcome && f.outcome !== "all" && r.outcome !== f.outcome) return false;
    if (f.state && f.state !== "all" && r.state.toUpperCase() !== f.state.toUpperCase()) return false;
    if (!q) return true;
    if (`${r.firm} ${r.person} ${r.email}`.toLowerCase().includes(q)) return true;
    return qd.length >= 3 && digits(r.phone).includes(qd);
  });
}

const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // a spreadsheet must not run a cell as a formula
  return `"${s.replace(/"/g, '""')}"`;
};
export function vaultCsv(rows: VaultRow[]): string {
  const head = ["Date", "Time", "Firm", "Person", "Email", "Phone", "State", "Salesman", "Type", "Status", "Outcome", "Lost reason",
    "Outcome notes", "Times rescheduled", "Lead", "Zoom meeting id", "Zoom link", "Recording", "Deal amount", "Meeting id"];
  const lines = rows.map((r) => {
    const d = new Date(r.starts_at);
    return [d.toLocaleDateString("en-US"), d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), r.firm, r.person, r.email, r.phone,
      r.state, r.rep, VAULT_TYPES.find((t) => t.key === r.type)?.label || r.type, r.attendance, outcomeLabel(r.outcome), r.lost_reason || "",
      r.outcome_notes || "", r.reschedules, r.lead_released ? "Released (history kept)" : r.lead_id ? "Active" : "No lead",
      r.zoom_meeting_id || "", r.zoom_join_url || "", r.has_recording ? "Yes" : "No", r.amount ?? "", r.id];
  });
  return [head, ...lines].map((l) => l.map(cell).join(",")).join("\r\n");
}

// ───────────────────────────── Lead archive (admin only) ─────────────────────────────
/** A lead is archived once it was released: it belongs to nobody and must not appear in any working list. */
export const isArchivedLead = (l: { released_at?: string | null } | null | undefined): boolean => !!l?.released_at;

export interface ArchiveRow {
  id: string; firm: string; person: string; email: string; phone: string; state: string;
  rep_id: string | null; rep: string; pulled_at: string; released_at: string; reason: string; stage: string;
  calls: number; texts: number; linkedin: number; emails: number; meetings: number;
  last_meeting: VaultOutcome | null; last_meeting_at: string | null; deal_status: string | null; amount: number | null;
}
export interface ArchiveFilter { q?: string; from?: string; to?: string; rep?: string; state?: string; met?: string }

/** from / to are the dates the lead was released (YYYY-MM-DD, inclusive); met = "yes" (had a sales meeting) or "no". */
export function filterArchive(rows: ArchiveRow[], f: ArchiveFilter): ArchiveRow[] {
  const q = (f.q || "").trim().toLowerCase();
  const qd = digits(q);
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  const to = f.to ? new Date(`${f.to}T23:59:59.999`).getTime() : null;
  return rows.filter((r) => {
    const t = Date.parse(r.released_at);
    if (from != null && t < from) return false;
    if (to != null && t > to) return false;
    if (f.rep && f.rep !== "all" && r.rep_id !== f.rep) return false;
    if (f.state && f.state !== "all" && r.state.toUpperCase() !== f.state.toUpperCase()) return false;
    if (f.met === "yes" && !r.meetings) return false;
    if (f.met === "no" && r.meetings) return false;
    if (!q) return true;
    if (`${r.firm} ${r.person} ${r.email}`.toLowerCase().includes(q)) return true;
    return qd.length >= 3 && digits(r.phone).includes(qd);
  });
}

export function archiveCsv(rows: ArchiveRow[]): string {
  const head = ["Released", "Firm", "Person", "Email", "Phone", "State", "Last salesman", "Pulled", "Why it ended", "Stage when released",
    "Calls", "Texts", "LinkedIn", "Emails", "Meetings", "Last meeting", "Last meeting result", "Deal", "Deal amount", "Lead id"];
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US") : "");
  const lines = rows.map((r) => [day(r.released_at), r.firm, r.person, r.email, r.phone, r.state, r.rep, day(r.pulled_at), r.reason, r.stage,
    r.calls, r.texts, r.linkedin, r.emails, r.meetings, day(r.last_meeting_at), r.last_meeting ? outcomeLabel(r.last_meeting) : "",
    r.deal_status || "", r.amount ?? "", r.id]);
  return [head, ...lines].map((l) => l.map(cell).join(",")).join("\r\n");
}

// ───────────────────────────── loaders (admin RLS) ─────────────────────────────
const db = supabase as any;
async function pageAll(make: (from: number, to: number) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
async function byIds(table: string, cols: string, key: string, ids: string[]): Promise<any[]> {
  const out: any[] = [];
  const uniq = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < uniq.length; i += 150) {
    const { data, error } = await db.from(table).select(cols).in(key, uniq.slice(i, i + 150));
    if (error) throw new Error(error.message);
    out.push(...(data || []));
  }
  return out;
}

/** Names of everyone who ever held a meeting, removed salesmen included. */
export async function loadRepNames(): Promise<Map<string, string>> {
  const [{ data: profs }, { data: gone }] = await Promise.all([
    db.from("employee_profiles").select("user_id, full_name, email"),
    db.from("nl_removed_salesmen").select("user_id, full_name, email"),
  ]);
  const m = new Map<string, string>();
  ((gone || []) as any[]).forEach((g) => m.set(g.user_id, `${g.full_name || g.email || "Former salesman"} (removed)`));
  ((profs || []) as any[]).forEach((p) => { if (p.user_id) m.set(p.user_id, p.full_name || p.email || "Unnamed"); });
  return m;
}

export async function loadVault(): Promise<{ rows: VaultRow[]; reps: { id: string; name: string }[] }> {
  const events = (await pageAll((f, t) => db.from("bdr_calendar_events")
    .select("id,user_id,lead_id,title,starts_at,ends_at,created_at,attendance,source,meeting_kind,metadata,zoom_meeting_id,zoom_join_url,reschedule_count,client_id")
    .or(`client_id.is.null,client_id.eq.${NL_INTERNAL}`).order("starts_at", { ascending: false }).order("id").range(f, t)))
    .filter(isVaultMeeting);
  const [leads, outcomes, recs, names] = await Promise.all([
    byIds("nl_bdr_leads", "id,business_name,owner_name,email,phone,owner_direct_phone,state,released_at,pipeline_stage,status,crm_deal_id", "id", events.map((e) => e.lead_id)),
    byIds("bdr_meeting_outcomes", "event_id,result,attendance,primary_lost_reason,notes,logged_at", "event_id", events.map((e) => e.id)),
    byIds("nl_meeting_recordings", "event_id", "event_id", events.map((e) => e.id)),
    loadRepNames(),
  ]);
  const deals = await byIds("crm_deals", "id,initial_fee,deal_value,recurring_fee", "id", leads.map((l) => l.crm_deal_id));
  const leadMap = new Map(leads.map((l) => [l.id, l]));
  const dealMap = new Map(deals.map((d) => [d.id, d]));
  const outMap = new Map<string, any>();
  outcomes.sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at))).forEach((o) => outMap.set(o.event_id, o));
  const recSet = new Set(recs.map((r) => r.event_id));
  const rows: VaultRow[] = events.map((e) => {
    const l = e.lead_id ? leadMap.get(e.lead_id) : null;
    const o = outMap.get(e.id) || null;
    const m = e.metadata || {};
    const d = l?.crm_deal_id ? dealMap.get(l.crm_deal_id) : null;
    const amt = d ? Number(d.initial_fee || d.deal_value || 0) : 0;
    return {
      id: e.id, starts_at: e.starts_at, ends_at: e.ends_at, created_at: e.created_at,
      firm: l?.business_name || m.business_name || e.title || "—", person: l?.owner_name || m.customer_name || "",
      email: l?.email || m.email || "", phone: l?.owner_direct_phone || l?.phone || m.phone || "", state: l?.state || m.state || "",
      rep_id: e.user_id, rep: names.get(e.user_id) || "Former salesman", type: vaultType(e), kind: e.meeting_kind, source: e.source,
      attendance: e.attendance || "pending", outcome: vaultOutcome(e, o), lost_reason: o?.primary_lost_reason || null, outcome_notes: o?.notes || null,
      lead_id: e.lead_id, lead_released: !!l?.released_at, lead_stage: l?.pipeline_stage || null,
      zoom_meeting_id: e.zoom_meeting_id, zoom_join_url: e.zoom_join_url, has_recording: recSet.has(e.id),
      amount: amt > 0 ? amt : null, reschedules: Number(e.reschedule_count || 0),
    };
  });
  const repIds = Array.from(new Set(rows.map((r) => r.rep_id).filter(Boolean))) as string[];
  const reps = repIds.map((id) => ({ id, name: names.get(id) || "Former salesman" })).sort((a, b) => a.name.localeCompare(b.name));
  return { rows, reps };
}

export interface LeadFile {
  lead: any | null; deal: any | null; leadEvents: any[]; allOutcomes: any[]; objections: any[];
  form2: { q: string; a: string }[]; numbers: any | null;
  timeline: { at: string; title: string; detail?: string | null; who?: string | null }[];
}
export interface VaultDetail extends LeadFile {
  event: any; outcomes: any[]; attendees: any[]; recordings: any[];
  form1: { q: string; a: string }[]; bookedBy: string; heldBy: string;
}
export interface ArchiveDetail extends LeadFile {
  meetings: { id: string; starts_at: string; kind: string | null; rep: string; attendance: string; outcome: VaultOutcome; notes: string | null; lost_reason: string | null }[];
  form1: { q: string; a: string }[];
}
const pretty = (k: string) => String(k || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const show = (v: any): string => v == null || v === "" ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : Array.isArray(v) ? v.map(show).join(", ")
  : typeof v === "object" ? Object.entries(v).map(([k, x]) => `${pretty(k)}: ${show(x)}`).join(" · ") : String(v);
const usd = (n: any) => (n == null || n === "" ? null : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const q = (p: Promise<any> | any) => Promise.resolve(p).then((r: any) => r?.data || []).catch(() => []);

/** Discovery Meeting (1): what was typed when the meeting was booked. */
async function form1Of(event: any): Promise<{ q: string; a: string }[]> {
  const m = event?.metadata || {};
  const form1: { q: string; a: string }[] = [];
  const f1 = (qq: string, v: any) => { if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) form1.push({ q: qq, a: show(v) }); };
  f1("Name", m.customer_name); f1("Business", m.business_name); f1("Email", m.email); f1("Phone", m.phone);
  f1("Interested in", m.modules_of_interest); f1("Has a sales team", m.has_sales_team); f1("Sales team size", m.sales_team_size);
  f1("Notes at booking", event?.notes);
  if (m.form_submission_id) {
    const sub = (await q(db.from("form_submissions").select("form_id, submission_data").eq("id", m.form_submission_id)))[0];
    if (sub) {
      const fields = await q(db.from("form_fields").select("field_key, field_label").eq("form_id", sub.form_id));
      const lab = new Map((fields as any[]).map((x) => [x.field_key, x.field_label]));
      Object.entries(sub.submission_data || {}).forEach(([k, v]) => form1.push({ q: lab.get(k) || pretty(k), a: show(v) }));
    }
  }
  return form1;
}

/** Everything ever recorded on one lead: calls, texts, LinkedIn, emails, notes, meetings, outcomes, objections, Onboarding Prep (2) and the deal. */
async function loadLeadFile(leadId: string | null, names: Map<string, string>): Promise<LeadFile> {
  if (!leadId) return { lead: null, deal: null, leadEvents: [], allOutcomes: [], objections: [], form2: [], numbers: null, timeline: [] };
  const [leadRows, leadEvents, objections, callLog, callOutcomes, acts, leadTexts, numbers, allOutcomes, textLeads, emailLeads] = await Promise.all([
    q(db.from("nl_bdr_leads").select("*").eq("id", leadId)),
    q(db.from("bdr_calendar_events").select("id,user_id,starts_at,created_at,attendance,meeting_kind,source,title,metadata,notes,lead_id").eq("lead_id", leadId).order("starts_at")),
    q(db.from("nl_bdr_objections").select("objection_category,meeting_kind,outcome_logged,created_at,user_id").eq("lead_id", leadId).order("created_at")),
    q(db.from("nl_lead_call_log").select("user_id,outcome,notes,called_at,phone").eq("lead_id", leadId).order("called_at")),
    q(db.from("bdr_call_outcomes").select("bdr_user_id,outcome,objection_type,logged_at").eq("lead_id", leadId).order("logged_at")),
    q(db.from("crm_activities").select("activity_type,activity_note,created_by,created_at").eq("related_id", leadId).order("created_at")),
    q(db.from("nl_lead_texts").select("*").eq("lead_id", leadId)),
    q(db.from("nl_discovery_numbers").select("*").eq("lead_id", leadId).order("updated_at", { ascending: false }).limit(1)),
    q(db.from("bdr_meeting_outcomes").select("*").eq("lead_id", leadId).order("logged_at")),
    q(db.from("nl_text_leads").select("id,rep_user_id,text_sent_at,li_sent_at,li_accepted_at,outcome,outcome_channel,outcome_at").eq("lead_id", leadId)),
    q(db.from("nl_email_leads").select("rep_user_id,status,sent_at,outcome_at,followup_count,last_followup_at,media_title,owner_email").eq("lead_id", leadId)),
  ]);
  const lead = leadRows[0] || null;
  const deal = lead?.crm_deal_id ? (await q(db.from("crm_deals").select("*").eq("id", lead.crm_deal_id)))[0] || null : null;
  const sends = textLeads.length ? await byIds("nl_text_sends", "text_lead_id,rep_user_id,channel,body,sent_at,created_at", "text_lead_id", (textLeads as any[]).map((t) => t.id)).catch(() => []) : [];

  // Onboarding Prep (2): the closing prep, kept on the deal.
  const form2: { q: string; a: string }[] = [];
  const f2 = (qq: string, v: any) => { if (v != null && v !== "") form2.push({ q: qq, a: show(v) }); };
  if (deal?.close_prep_completed_at) {
    f2("Filled in", new Date(deal.close_prep_completed_at).toLocaleString());
    f2("Package", pretty(deal.package || "")); f2("Pricing model", pretty(deal.pricing_model || "")); f2("Billing", pretty(deal.billing_cadence || ""));
    f2("Setup fee", usd(deal.initial_fee)); f2("Monthly", usd(deal.recurring_fee)); f2("Annual (first year)", usd(deal.annual_amount_first));
    f2("Commission", deal.commission_rate != null ? `${deal.commission_rate}%` : null); f2("Average client value", usd(deal.avg_client_value));
    f2("Payment plan", deal.payment_plan ? pretty(String(deal.payment_plan)) : null); f2("Success measure (KPI)", deal.retainer_kpi);
    f2("Closing notes", deal.closing_notes); f2("Closer", deal.closer_name);
  }

  const T: LeadFile["timeline"] = [];
  if (lead) T.push({ at: lead.created_at, title: "Lead pulled", who: names.get(lead.user_id) || null });
  (callLog as any[]).forEach((c) => T.push({ at: c.called_at, title: `Call · ${c.outcome || "logged"}`, detail: c.notes, who: names.get(c.user_id) || null }));
  (callOutcomes as any[]).forEach((c) => T.push({ at: c.logged_at, title: `Call outcome · ${c.outcome}`, detail: c.objection_type ? `Objection: ${pretty(c.objection_type)}` : null, who: names.get(c.bdr_user_id) || null }));
  (leadTexts as any[]).forEach((t) => T.push({ at: t.sent_at || t.created_at, title: "Text sent from the Dialer", detail: t.body || t.message || null, who: names.get(t.rep_user_id) || null }));
  const SEND: Record<string, string> = { text: "Text sent", li_connect: "LinkedIn connection request sent", li_message: "LinkedIn message sent" };
  (sends as any[]).forEach((x) => T.push({ at: x.sent_at || x.created_at, title: SEND[x.channel] || pretty(x.channel), detail: x.body, who: names.get(x.rep_user_id) || null }));
  (textLeads as any[]).forEach((t) => {
    const who = names.get(t.rep_user_id) || null;
    const has = (ch: string[]) => (sends as any[]).some((x) => x.text_lead_id === t.id && ch.includes(x.channel));
    if (t.text_sent_at && !has(["text"])) T.push({ at: t.text_sent_at, title: "Text sent", who });
    if (t.li_sent_at && !has(["li_connect", "li_message"])) T.push({ at: t.li_sent_at, title: "LinkedIn connection request sent", who });
    if (t.li_accepted_at) T.push({ at: t.li_accepted_at, title: "LinkedIn request accepted", who });
    if (t.outcome_at) T.push({ at: t.outcome_at, title: `${t.outcome_channel === "text" ? "Text" : "LinkedIn"} result · ${pretty(t.outcome || "")}`, who });
  });
  (emailLeads as any[]).forEach((m) => {
    const who = names.get(m.rep_user_id) || null;
    if (m.sent_at) T.push({ at: m.sent_at, title: "Cold email sent", detail: [m.owner_email, m.media_title].filter(Boolean).join(" · ") || null, who });
    if (m.last_followup_at) T.push({ at: m.last_followup_at, title: `Follow-up email sent${m.followup_count ? ` (${m.followup_count} so far)` : ""}`, who });
    if (m.outcome_at) T.push({ at: m.outcome_at, title: `Email result · ${pretty(m.status || "")}`, who });
  });
  (acts as any[]).forEach((a) => T.push({ at: a.created_at, title: pretty(a.activity_type || "Note"), detail: a.activity_note, who: names.get(a.created_by) || null }));
  (leadEvents as any[]).filter((e) => e.meeting_kind || e.source !== "dialer").forEach((e) => {
    T.push({ at: e.created_at, title: `${pretty(e.meeting_kind || "meeting")} booked for ${new Date(e.starts_at).toLocaleString()}`, who: names.get(e.user_id) || null });
    if (Date.parse(e.starts_at) <= Date.now()) T.push({ at: e.starts_at, title: `${pretty(e.meeting_kind || "meeting")} · ${pretty(e.attendance || "no outcome logged")}`, who: names.get(e.user_id) || null });
  });
  (allOutcomes as any[]).forEach((o) => T.push({ at: o.logged_at, title: `Outcome · ${pretty(o.meeting_kind || "")} · ${pretty(o.result || o.attendance || "")}`,
    detail: [o.primary_lost_reason ? `Reason: ${pretty(o.primary_lost_reason)}` : null, o.next_step ? `Next: ${pretty(o.next_step)}` : null, o.notes].filter(Boolean).join(" · ") || null, who: names.get(o.rep_user_id) || null }));
  (objections as any[]).forEach((o) => T.push({ at: o.created_at, title: `Objection · ${pretty(o.objection_category)}`, who: names.get(o.user_id) || null }));
  (Array.isArray(lead?.outcome_history) ? lead.outcome_history : []).forEach((h: any) => { if (h?.timestamp) T.push({ at: h.timestamp, title: h.label || pretty(String(h.outcome || "Update")), detail: h.notes || h.note || null }); });
  if (deal?.close_prep_completed_at) T.push({ at: deal.close_prep_completed_at, title: "Onboarding Prep (2) (closing prep) filled in" });
  if (deal?.paid_signed_at) T.push({ at: deal.paid_signed_at, title: "Paid & signed — won" });
  if (deal?.lost_at) T.push({ at: deal.lost_at, title: `Deal lost${deal.lost_reason ? ` · ${pretty(deal.lost_reason)}` : ""}` });
  if (lead?.released_at) T.push({ at: lead.released_at, title: "Lead released — moved to the archive, history kept" });

  return { lead, deal, leadEvents, allOutcomes, objections, form2, numbers: (numbers as any[])[0] || null,
    timeline: T.filter((x) => x.at).sort((a, b) => String(b.at).localeCompare(String(a.at))) };
}

export async function loadVaultDetail(eventId: string): Promise<VaultDetail | null> {
  const { data: event } = await db.from("bdr_calendar_events").select("*").eq("id", eventId).maybeSingle();
  if (!event) return null;
  const names = await loadRepNames();
  const [file, outcomes, attendees, recordings, form1] = await Promise.all([
    loadLeadFile(event.lead_id, names),
    q(db.from("bdr_meeting_outcomes").select("*").eq("event_id", eventId).order("logged_at")),
    q(db.from("bdr_meeting_attendees").select("name,email,phone").eq("event_id", eventId)),
    q(db.from("nl_meeting_recordings").select("id,title,zoom_share_url,zoom_share_password,duration_minutes,status,video_path,started_at").eq("event_id", eventId)),
    form1Of(event),
  ]);
  const m = event.metadata || {};
  const bookedBy = m.via === "meeting_link" ? "The prospect, from a meeting link"
    : ["booking_form", "round_robin", "external_booking"].includes(event.source) ? "The prospect, on the booking page"
    : `${names.get(event.user_id) || "Former salesman"}${event.source === "dialer" ? " (from the dialer)" : ""}`;
  return { ...file, event, outcomes, attendees, recordings, form1, bookedBy, heldBy: names.get(event.user_id) || "Former salesman" };
}

const NL_LEADS = `client_id.is.null,client_id.eq.${NL_INTERNAL}`;
const countBy = (rows: any[], key = "lead_id") => rows.reduce((m, r) => m.set(r[key], (m.get(r[key]) || 0) + 1), new Map<string, number>());

/** Every released lead, newest first, with how much work went into it. */
export async function loadArchive(): Promise<{ rows: ArchiveRow[]; reps: { id: string; name: string }[] }> {
  const leads = await pageAll((f, t) => db.from("nl_bdr_leads")
    .select("id,user_id,business_name,owner_name,email,phone,owner_direct_phone,state,created_at,released_at,closed_out_reason,pipeline_stage,status,crm_deal_id,outcome_history")
    .not("released_at", "is", null).or(NL_LEADS).order("released_at", { ascending: false }).order("id").range(f, t));
  const ids = leads.map((l) => l.id);
  const [calls, callOut, dialTexts, textLeads, emailLeads, events, deals, names] = await Promise.all([
    byIds("nl_lead_call_log", "lead_id", "lead_id", ids), byIds("bdr_call_outcomes", "lead_id", "lead_id", ids),
    byIds("nl_lead_texts", "lead_id", "lead_id", ids), byIds("nl_text_leads", "lead_id,text_sent_at,li_sent_at", "lead_id", ids),
    byIds("nl_email_leads", "lead_id,sent_at", "lead_id", ids),
    byIds("bdr_calendar_events", "id,lead_id,starts_at,attendance,source,meeting_kind,metadata", "lead_id", ids),
    byIds("crm_deals", "id,status,initial_fee,deal_value", "id", leads.map((l) => l.crm_deal_id)),
    loadRepNames(),
  ]);
  const meets = events.filter(isVaultMeeting).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
  const outs = await byIds("bdr_meeting_outcomes", "event_id,result,attendance,logged_at", "event_id", meets.map((e) => e.id));
  const outMap = new Map<string, any>();
  outs.sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at))).forEach((o) => outMap.set(o.event_id, o));
  const c1 = countBy(calls), c2 = countBy(callOut), tx = countBy(dialTexts), mt = countBy(meets);
  const dealMap = new Map(deals.map((d) => [d.id, d]));
  const rows: ArchiveRow[] = leads.map((l) => {
    const last = [...meets].reverse().find((e) => e.lead_id === l.id) || null;
    const tl = textLeads.filter((t) => t.lead_id === l.id);
    const d = l.crm_deal_id ? dealMap.get(l.crm_deal_id) : null;
    const amt = d ? Number(d.initial_fee || d.deal_value || 0) : 0;
    const hist = Array.isArray(l.outcome_history) ? l.outcome_history : [];
    const lastNote = [...hist].reverse().find((h: any) => h?.label && !String(h.label).startsWith("Released"))?.label;
    return {
      id: l.id, firm: l.business_name || "—", person: l.owner_name || "", email: l.email || "", phone: l.owner_direct_phone || l.phone || "",
      state: l.state || "", rep_id: l.user_id, rep: names.get(l.user_id) || "Former salesman", pulled_at: l.created_at, released_at: l.released_at,
      reason: [l.closed_out_reason, lastNote].filter(Boolean).join(" · ") || "Released", stage: l.pipeline_stage || "cold",
      calls: Math.max(c1.get(l.id) || 0, c2.get(l.id) || 0), texts: (tx.get(l.id) || 0) + tl.filter((t) => t.text_sent_at).length,
      linkedin: tl.filter((t) => t.li_sent_at).length, emails: emailLeads.filter((m) => m.lead_id === l.id && m.sent_at).length,
      meetings: mt.get(l.id) || 0, last_meeting: last ? vaultOutcome(last, outMap.get(last.id) || null) : null, last_meeting_at: last?.starts_at || null,
      deal_status: d?.status || null, amount: amt > 0 ? amt : null,
    };
  });
  const repIds = Array.from(new Set(rows.map((r) => r.rep_id).filter(Boolean))) as string[];
  return { rows, reps: repIds.map((id) => ({ id, name: names.get(id) || "Former salesman" })).sort((a, b) => a.name.localeCompare(b.name)) };
}

export async function loadArchiveDetail(leadId: string): Promise<ArchiveDetail | null> {
  const names = await loadRepNames();
  const file = await loadLeadFile(leadId, names);
  if (!file.lead) return null;
  const meets = file.leadEvents.filter(isVaultMeeting);
  const outMap = new Map<string, any>();
  file.allOutcomes.forEach((o) => outMap.set(o.event_id, o));
  const first = meets.find((e) => e.meeting_kind === "discovery") || meets[0] || null;
  return {
    ...file, form1: first ? await form1Of(first) : [],
    meetings: [...meets].reverse().map((e) => {
      const o = outMap.get(e.id) || null;
      return { id: e.id, starts_at: e.starts_at, kind: e.meeting_kind, rep: names.get(e.user_id) || "Former salesman", attendance: e.attendance || "pending",
        outcome: vaultOutcome(e, o), notes: o?.notes || null, lost_reason: o?.primary_lost_reason || null };
    }),
  };
}
