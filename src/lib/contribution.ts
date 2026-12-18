/**
 * What NewLight contributed (Dec 18 2026, Niko: "how do we track who came from us?"). For one firm and a period:
 * visitors, leads, meetings, clients and revenue that came through the channels NewLight runs, and their share of
 * everything the firm got. Shown on the firm's AI Insights and, for every client, on NewLight's AI Insights.
 *
 * What counts as "from NewLight" (strict, so the number holds up in front of the client):
 *  - website form leads from the NewLight tracker (crm_contacts.lead_source "Website · <channel>", tag website-lead)
 *  - calls to a NewLight tracking number (attribution_events, event_type call)
 *  - the firm's pipeline leads whose source is a channel NewLight runs (website, form, ads, Google Business Profile,
 *    LinkedIn, SEO, AI visibility, landing pages, funnels, social), or that started as one of those web contacts
 *  - revenue only where a deal was confirmed as coming from a tracked channel (attribution_revenue_links status confirmed)
 * The firm's own sources (referrals, their own lists and cold calls) count toward the total, never toward NewLight.
 * contribution() is pure (tested in src/test/contribution.test.ts); loadContribution() fetches.
 */
import { supabase } from "@/integrations/supabase/client";

export interface WebEv { client_id: string; event_type: string; channel: string | null; visitor_id: string | null; created_at: string }
export interface CallEv { client_id: string; event_type: string; channel: string | null; source: string | null; contact_phone: string | null; occurred_at: string }
export interface Contact { id: string; client_id: string; lead_source: string | null; tags: string[] | null; pipeline_stage: string | null; number_of_appointments: number | null; created_at: string }
export interface FirmLead { client_id: string; crm_contact_id: string | null; lead_source: string | null; source_type: string | null; outreach_channel: string | null; meeting_booked: boolean | null; pipeline_stage: string | null; created_at: string }
export interface RevLink { client_id: string; matched_amount: number | null; status: string | null; created_at: string; channel: string | null }
export interface ContributionInput { webEvents: WebEv[]; calls: CallEv[]; contacts: Contact[]; firmLeads: FirmLead[]; revenue: RevLink[] }

const OURS = /^(website|web|form|ads?|paid|google ads|meta|facebook|gbp|google business|linkedin|seo|organic|ai|ai visibility|landing|funnel|social)/i;
const webSource = (s: string | null) => !!s && /^website\b/i.test(s);
const chOf = (s: string | null) => (s && webSource(s) ? s.replace(/^website\s*·\s*/i, "") || "Website" : s || "Other");
export const isOurs = (l: Pick<FirmLead, "lead_source" | "source_type" | "outreach_channel">) => OURS.test(String(l.lead_source || l.source_type || l.outreach_channel || "").trim());

export interface Share { ours: number; all: number; pct: number | null }
const share = (ours: number, all: number): Share => ({ ours, all, pct: all ? ours / all : null });
export interface ChannelRow { channel: string; visitors: number; leads: number; meetings: number; won: number }
export interface Contribution {
  visitors: number; leads: Share; meetings: Share; won: Share; calls: number; revenue: number;
  channels: ChannelRow[];
}

export function contribution(i: ContributionInput, start: string | null, end: string | null): Contribution {
  const inP = (iso: string) => (!start || iso >= start) && (!end || iso < end);
  const web = i.webEvents.filter((e) => inP(e.created_at));
  const visitors = new Set(web.filter((e) => e.event_type === "pageview").map((e) => e.visitor_id || e.created_at)).size;
  const calls = i.calls.filter((c) => c.event_type === "call" && inP(c.occurred_at));
  const contacts = i.contacts.filter((c) => inP(c.created_at));
  const webContacts = contacts.filter((c) => webSource(c.lead_source) || (c.tags || []).includes("website-lead"));
  const webIds = new Set(i.contacts.filter((c) => webSource(c.lead_source) || (c.tags || []).includes("website-lead")).map((c) => c.id));
  const leads = i.firmLeads.filter((l) => inP(l.created_at));
  const oursLead = (l: FirmLead) => isOurs(l) || (!!l.crm_contact_id && webIds.has(l.crm_contact_id));
  // A web contact that became a pipeline lead is one lead, not two.
  const linked = new Set(leads.filter((l) => l.crm_contact_id).map((l) => l.crm_contact_id!));
  const contactsOnly = contacts.filter((c) => !linked.has(c.id));
  const webOnly = webContacts.filter((c) => !linked.has(c.id));

  const oursLeads = leads.filter(oursLead);
  const leadsOurs = oursLeads.length + webOnly.length + calls.length;
  const leadsAll = leads.length + contactsOnly.length + calls.length;
  const met = (l: FirmLead) => !!l.meeting_booked || ["warm", "hot", "won"].includes(String(l.pipeline_stage || ""));
  const metC = (c: Contact) => (c.number_of_appointments || 0) > 0;
  const wonL = (l: FirmLead) => l.pipeline_stage === "won";
  const wonC = (c: Contact) => /won|client|customer/i.test(String(c.pipeline_stage || ""));
  const meetings = share(oursLeads.filter(met).length + webOnly.filter(metC).length, leads.filter(met).length + contactsOnly.filter(metC).length);
  const won = share(oursLeads.filter(wonL).length + webOnly.filter(wonC).length, leads.filter(wonL).length + contactsOnly.filter(wonC).length);
  const revenue = i.revenue.filter((r) => r.status === "confirmed" && inP(r.created_at)).reduce((n, r) => n + Number(r.matched_amount || 0), 0);

  const m = new Map<string, ChannelRow>();
  const row = (c: string) => { const k = c || "Other"; if (!m.has(k)) m.set(k, { channel: k, visitors: 0, leads: 0, meetings: 0, won: 0 }); return m.get(k)!; };
  const vis = new Map<string, Set<string>>();
  for (const e of web) if (e.event_type === "pageview") { const k = e.channel || "Direct"; if (!vis.has(k)) vis.set(k, new Set()); vis.get(k)!.add(e.visitor_id || e.created_at); }
  vis.forEach((v, k) => { row(k).visitors = v.size; });
  for (const c of webOnly) { const r = row(chOf(c.lead_source)); r.leads++; if (metC(c)) r.meetings++; if (wonC(c)) r.won++; }
  for (const l of oursLeads) { const src = String(l.lead_source || l.source_type || l.outreach_channel || ""); const r = row(webSource(src) ? chOf(src) : src.charAt(0).toUpperCase() + src.slice(1)); r.leads++; if (met(l)) r.meetings++; if (wonL(l)) r.won++; }
  for (const c of calls) row(`Calls · ${c.channel || c.source || "tracking number"}`).leads++;
  const channels = [...m.values()].sort((a, b) => b.leads - a.leads || b.visitors - a.visitors);

  return { visitors, leads: share(leadsOurs, leadsAll), meetings, won, calls: calls.length, revenue, channels };
}

/** Is tracking set up? (the "Tracking" section) */
export interface TrackingHealth { tracker: boolean; trackerLast: string | null; callNumber: boolean; searchConsole: boolean; ads: boolean }

/* ---------------- loader ---------------- */
const db = supabase as any;
const many = async (q: any) => { const { data } = await q; return (data || []) as any[]; };
/** clientIds: the firms to load (one in a firm account; every live client on NewLight's side). */
export async function loadContribution(clientIds: string[], since: string | null): Promise<{ input: ContributionInput; health: Record<string, TrackingHealth> }> {
  if (!clientIds.length) return { input: { webEvents: [], calls: [], contacts: [], firmLeads: [], revenue: [] }, health: {} };
  const s = since || "2000-01-01T00:00:00Z";
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const [webEvents, calls, contacts, firmLeads, revenue, lastWeb, callAny, kw, adc] = await Promise.all([
    many(db.from("website_events").select("client_id, event_type, channel, visitor_id, created_at").in("client_id", clientIds).gte("created_at", s).limit(50000)),
    many(db.from("attribution_events").select("client_id, event_type, channel, source, contact_phone, occurred_at").in("client_id", clientIds).gte("occurred_at", s).limit(20000)),
    many(db.from("crm_contacts").select("id, client_id, lead_source, tags, pipeline_stage, number_of_appointments, created_at").in("client_id", clientIds).limit(50000)),
    many(db.from("firm_nl_bdr_leads").select("client_id, crm_contact_id, lead_source, source_type, outreach_channel, meeting_booked, pipeline_stage, created_at").in("client_id", clientIds).gte("created_at", s).limit(50000)),
    many(db.from("attribution_revenue_links").select("client_id, matched_amount, status, created_at, attribution_events(channel)").in("client_id", clientIds).gte("created_at", s).limit(5000)),
    many(db.from("website_events").select("client_id, created_at").in("client_id", clientIds).gte("created_at", weekAgo).order("created_at", { ascending: false }).limit(2000)),
    many(db.from("attribution_events").select("client_id").in("client_id", clientIds).eq("event_type", "call").limit(2000)),
    many(db.from("seo_keywords").select("client_id").in("client_id", clientIds).limit(5000)),
    many(db.from("ad_account_connections").select("client_id").in("client_id", clientIds).limit(500)),
  ]);
  const health: Record<string, TrackingHealth> = {};
  for (const id of clientIds) {
    const lw = lastWeb.find((x) => x.client_id === id);
    health[id] = { tracker: !!lw, trackerLast: lw?.created_at || null, callNumber: callAny.some((x) => x.client_id === id), searchConsole: kw.some((x) => x.client_id === id), ads: adc.some((x) => x.client_id === id) };
  }
  return {
    input: { webEvents, calls, contacts, firmLeads, revenue: revenue.map((r: any) => ({ client_id: r.client_id, matched_amount: r.matched_amount, status: r.status, created_at: r.created_at, channel: r.attribution_events?.channel || null })) },
    health,
  };
}
export const forClient = (i: ContributionInput, id: string): ContributionInput => ({
  webEvents: i.webEvents.filter((x) => x.client_id === id), calls: i.calls.filter((x) => x.client_id === id), contacts: i.contacts.filter((x) => x.client_id === id),
  firmLeads: i.firmLeads.filter((x) => x.client_id === id), revenue: i.revenue.filter((x) => x.client_id === id),
});
