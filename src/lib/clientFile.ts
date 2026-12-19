import { supabase } from "@/integrations/supabase/client";

/**
 * Won Clients → Clients: one file per client (profile, not service results). Everything is read from
 * the client's sub-account row, the deal that provisioned it, the lead it came from and that lead's
 * lead-pool firm. Service results (SEO, revenue we made them) live in Growth Systems.
 */
const db = supabase as any;

export interface ClientListRow {
  id: string; business: string; owner: string | null; pkg: string | null; cadence: string | null;
  salesman: string | null; status: "current" | "former" | "paused"; startedAt: string | null;
  nextDue: { date: string; amount: number; label: string | null; overdue: boolean } | null;
  lifetime: number;
}

/** Date-only columns (due_date, annual_anchor_date) are calendar days: read them in local time, not UTC. */
export function localDay(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(s);
}
/** A payment is late once its due day is over (end of that day, local time). */
export function dueAt(s: string): Date { const d = localDay(s)!; d.setHours(23, 59, 59, 999); return d; }
export const OPEN_EXCLUDE = ["paid", "cancelled", "waived"];

const DEMO_OR_INTERNAL = ["6e1a0c00-0000-4000-8000-00000000a001", "00000000-0000-0000-0000-0000000000ff"];

async function names(ids: string[]): Promise<Map<string, string>> {
  const u = Array.from(new Set(ids.filter(Boolean)));
  if (!u.length) return new Map();
  const { data } = await db.from("employee_profiles").select("user_id, full_name").in("user_id", u);
  return new Map(((data || []) as any[]).map((p) => [p.user_id, p.full_name]));
}

/** Every client that has paid + signed (Pay & Sign), current and former. */
export async function loadClientList(): Promise<ClientListRow[]> {
  const { data: deals } = await db.from("crm_deals")
    .select("id, provisioned_client_id, assigned_user, paid_signed_at, package, billing_cadence, work_paused_at")
    .not("provisioned_client_id", "is", null)
    .or("paid_signed_at.not.is.null,pay_sign_status.eq.paid_signed,pay_sign_status.eq.no_charge")
    .order("paid_signed_at", { ascending: false });
  const list = ((deals || []) as any[]).filter((d, i, a) => !DEMO_OR_INTERNAL.includes(d.provisioned_client_id)
    && a.findIndex((x) => x.provisioned_client_id === d.provisioned_client_id) === i);
  if (!list.length) return [];
  const clientIds = list.map((d) => d.provisioned_client_id);
  const dealIds = list.map((d) => d.id);
  const [{ data: clients }, { data: sched }, nm] = await Promise.all([
    db.from("clients").select("id, business_name, owner_name, former_client_at, billing_paused_at, status").in("id", clientIds),
    db.from("nl_billing_schedule").select("deal_id, due_date, amount, label, status, paid_at").in("deal_id", dealIds),
    names(list.map((d) => d.assigned_user)),
  ]);
  const cMap = new Map(((clients || []) as any[]).map((c) => [c.id, c]));
  const now = Date.now();
  // Archived workspaces (test clients) stay out of the Clients list (Dec 9 2026 audit).
  return list.filter((d) => (cMap.get(d.provisioned_client_id) as any)?.status !== "archived").map((d) => {
    const c = cMap.get(d.provisioned_client_id) || {};
    const rows = ((sched || []) as any[]).filter((s) => s.deal_id === d.id);
    const open = rows.filter((s) => !s.paid_at && !OPEN_EXCLUDE.includes(s.status))
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    return {
      id: d.provisioned_client_id, business: c.business_name || "Client", owner: c.owner_name || null,
      pkg: d.package || null, cadence: d.billing_cadence || null, salesman: nm.get(d.assigned_user) || null,
      status: c.former_client_at ? "former" : (c.billing_paused_at || d.work_paused_at) ? "paused" : "current",
      startedAt: d.paid_signed_at || null,
      nextDue: open ? { date: open.due_date, amount: Number(open.amount || 0), label: open.label, overdue: dueAt(open.due_date).getTime() < now } : null,
      lifetime: rows.filter((s) => s.paid_at || s.status === "paid").reduce((t, s) => t + Number(s.amount || 0), 0),
    } as ClientListRow;
  });
}

export interface ClientFile {
  client: any; deal: any | null; lead: any | null; firm: any | null; salesman: string | null;
  schedule: any[]; invoices: any[]; billing: any | null;
  documents: { env: any; signatures: any[] }[];
  people: { name: string; role: string; email: string | null; phone: string | null }[];
  contacted: { at: string; kind: string; to: string | null; what: string }[];
  meetings: any[]; commission: { owed: number; paid: number; rate: number | null } | null;
  crm: { provider: string | null; status: string | null; mode: string | null };
  login: { email: string | null; status: string | null; lastLogin: string | null };
}

export async function loadClientFile(clientId: string): Promise<ClientFile> {
  const [{ data: client }, { data: deals }] = await Promise.all([
    db.from("clients").select("*").eq("id", clientId).maybeSingle(),
    db.from("crm_deals").select("*").eq("provisioned_client_id", clientId).order("paid_signed_at", { ascending: false, nullsFirst: false }).limit(1),
  ]);
  const deal = deals?.[0] || null;
  const [{ data: leads }, { data: sched }, { data: invs }, { data: bills }, { data: crmConn }] = await Promise.all([
    deal ? db.from("nl_bdr_leads").select("*").eq("crm_deal_id", deal.id).limit(1) : Promise.resolve({ data: [] }),
    deal ? db.from("nl_billing_schedule").select("*").eq("deal_id", deal.id).order("due_date") : Promise.resolve({ data: [] }),
    db.from("invoices").select("*").or(`client_id.eq.${clientId},provisioned_client_id.eq.${clientId}`).order("created_at", { ascending: false }),
    db.from("billing_accounts").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1),
    db.from("crm_connections").select("crm_provider_name, connection_status").eq("client_id", clientId).limit(1),
  ]);
  const lead = leads?.[0] || null;

  const envFilter = [`provisioned_client_id.eq.${clientId}`];
  if (deal?.id) envFilter.push(`related_id.eq.${deal.id}`);
  if (deal?.service_agreement_envelope_id) envFilter.push(`id.eq.${deal.service_agreement_envelope_id}`);
  const [{ data: firmRows }, { data: envs }, { data: commSales }, nm] = await Promise.all([
    lead?.pool_firm_id ? db.from("nl_lead_pool_firms").select("*").eq("id", lead.pool_firm_id).limit(1) : Promise.resolve({ data: [] }),
    db.from("document_envelopes").select("*").or(envFilter.join(",")).order("created_at", { ascending: false }),
    deal ? db.from("nl_commission_sales").select("id").eq("deal_id", deal.id) : Promise.resolve({ data: [] }),
    names([deal?.assigned_user, lead?.user_id].filter(Boolean)),
  ]);
  const envIds = ((envs || []) as any[]).map((e) => e.id);
  const saleIds = ((commSales || []) as any[]).map((s) => s.id);
  const [{ data: sigs }, { data: entries }] = await Promise.all([
    envIds.length ? db.from("document_envelope_signatures").select("*").in("envelope_id", envIds) : Promise.resolve({ data: [] }),
    saleIds.length ? db.from("nl_commission_entries").select("amount, status, rate, payout_id").in("sale_id", saleIds) : Promise.resolve({ data: [] }),
  ]);

  // People at the firm (deduped by email/name).
  const people: ClientFile["people"] = [];
  const add = (name: string | null, role: string, email: string | null, phone: string | null) => {
    if (!name && !email && !phone) return;
    const key = (email || name || phone || "").toLowerCase();
    if (people.some((p) => (p.email || p.name || p.phone || "").toLowerCase() === key)) return;
    people.push({ name: name || email || phone || "Contact", role, email, phone });
  };
  add(client?.owner_name, "Owner", client?.owner_email, client?.owner_phone);
  add(client?.secondary_contact_name, "Secondary contact", client?.secondary_contact_email, client?.secondary_contact_phone);
  add(lead?.owner_name, "Owner (from lead)", lead?.email, lead?.owner_direct_phone || lead?.phone);
  if (lead?.front_desk_phone) add("Front desk", "Front desk", null, lead.front_desk_phone);
  if (bills?.[0]?.billing_email) add(bills[0].billing_email, "Billing contact", bills[0].billing_email, null);
  if (deal?.contact_id) {
    const { data: c } = await db.from("crm_contacts").select("full_name, email, phone").eq("id", deal.contact_id).maybeSingle();
    if (c) add(c.full_name, "Deal contact", c.email, c.phone);
  }

  // Who we've contacted and when: emails/SMS the app sent, rep texts/LinkedIn, dialer calls.
  const emails = people.map((p) => p.email).filter(Boolean) as string[];
  const [{ data: sends }, { data: calls }, { data: textLeads }] = await Promise.all([
    db.from("notification_send_log").select("created_at, channel, recipient_email, recipient_phone, subject, action_type")
      .or([`client_id.eq.${clientId}`, ...emails.map((e) => `recipient_email.eq."${e}"`)].join(",")).order("created_at", { ascending: false }).limit(100),
    lead ? db.from("bdr_call_outcomes").select("logged_at, outcome").eq("lead_id", lead.id).order("logged_at", { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
    lead ? db.from("nl_text_leads").select("id").eq("lead_id", lead.id) : Promise.resolve({ data: [] }),
  ]);
  const tIds = ((textLeads || []) as any[]).map((t) => t.id);
  const { data: texts } = tIds.length
    ? await db.from("nl_text_sends").select("sent_at, created_at, channel").in("text_lead_id", tIds).order("created_at", { ascending: false }).limit(50)
    : { data: [] };
  const contacted: ClientFile["contacted"] = [
    ...((sends || []) as any[]).map((s) => ({ at: s.created_at, kind: s.channel === "sms" ? "Text (app)" : "Email (app)", to: s.recipient_email || s.recipient_phone, what: s.subject || s.action_type })),
    ...((texts || []) as any[]).map((t) => ({ at: t.sent_at || t.created_at, kind: t.channel === "linkedin" ? "LinkedIn (rep)" : "Text (rep)", to: null, what: "Outreach message" })),
    ...((calls || []) as any[]).map((c) => ({ at: c.logged_at, kind: "Call (rep)", to: null, what: String(c.outcome || "").replace(/_/g, " ") })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));

  // Meetings: the lead's meetings (discovery → closing → onboarding) + service check-ins booked on Pay & Sign.
  const [{ data: leadMeetings }, { data: svcMeetings }] = await Promise.all([
    lead ? db.from("bdr_calendar_events").select("id, title, starts_at, meeting_kind, attendance, user_id, notes").eq("lead_id", lead.id).order("starts_at", { ascending: false }) : Promise.resolve({ data: [] }),
    db.from("bdr_calendar_events").select("id, title, starts_at, meeting_kind, attendance, user_id, notes").eq("client_id", clientId).in("source", ["service_meeting", "admin_weekly_recurring"]).order("starts_at"),
  ]);

  const ents = (entries || []) as any[];
  return {
    client, deal, lead, firm: firmRows?.[0] || null,
    salesman: nm.get(deal?.assigned_user) || nm.get(lead?.user_id) || null,
    schedule: (sched || []) as any[], invoices: (invs || []) as any[], billing: bills?.[0] || null,
    documents: ((envs || []) as any[]).map((env) => ({ env, signatures: ((sigs || []) as any[]).filter((s) => s.envelope_id === env.id) })),
    people, contacted,
    meetings: [...((leadMeetings || []) as any[]), ...((svcMeetings || []) as any[])]
      .filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i)
      .sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at))),
    commission: !ents.length ? null : {
      owed: ents.filter((e) => !e.payout_id && e.status !== "reversed").reduce((t, e) => t + Number(e.amount || 0), 0),
      paid: ents.filter((e) => e.payout_id).reduce((t, e) => t + Number(e.amount || 0), 0),
      rate: ents[0]?.rate ?? null,
    },
    crm: { provider: crmConn?.[0]?.crm_provider_name || null, status: crmConn?.[0]?.connection_status || null, mode: client?.crm_mode || null },
    login: { email: client?.owner_email || null, status: client?.invite_status || null, lastLogin: client?.portal_last_login_at || null },
  };
}
