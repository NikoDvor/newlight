import { inviteRoleFor, memberTitle } from "@/lib/firmTeam";
// Activation Meeting (4) starts from a won client and finishes the job (Dec 16 2026).
//  - activationQueue: which client records Activation Meeting (4) may open (paid + signed and not yet live first, then real
//    client records set up by hand with no deal, such as Squarely; never a Discovery Meeting (1) prospect workspace). Pure; tested in
//    src/test/firmGoLive.test.ts.
//  - goLive: after Activation Meeting (4) saves the firm, stamps the deal live, invites the owner, gives them a calendar and
//    booking link, and sends the "you're live" email. Every step checks what's already done, so pressing
//    Activate again only fills the gaps.
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { isSalesperson } from "@/lib/firmModules";

const db = supabase as any;

/** NewLight Internal and the NewLight Account demo: never activated as a firm. */
export const NOT_A_FIRM = ["6e1a0c00-0000-4000-8000-00000000a001", "00000000-0000-0000-0000-0000000000ff"];

export interface QueueDeal { id: string; provisioned_client_id: string | null; paid_signed_at: string | null; pay_sign_status: string | null; fully_activated_at: string | null; package: string | null }
export interface QueueClient { id: string; business_name: string | null; status: string | null; is_demo: boolean | null; firm_type: string | null; owner_name: string | null; provisional_profile?: string | null; onboarding_stage?: string | null }
export interface QueueRow { clientId: string; name: string; owner: string | null; pkg: string | null; paidAt: string | null; dealId: string | null; kind: "won" | "other"; demo?: boolean }

const paid = (d: QueueDeal) => !!d.paid_signed_at || d.pay_sign_status === "paid_signed";

export function activationQueue(deals: QueueDeal[], clients: QueueClient[]): QueueRow[] {
  const byId = new Map(clients.map((c) => [c.id, c]));
  // Dec 17 2026: a paid prospect's Discovery Meeting (1) demo account is the account that becomes theirs, so it counts as real here.
  const isProspectDemo = (c: QueueClient) => !!c.is_demo && c.onboarding_stage === "prospect_demo";
  const real = (c: QueueClient | undefined): c is QueueClient => !!c && (!c.is_demo || isProspectDemo(c)) && c.status !== "archived" && !NOT_A_FIRM.includes(c.id);
  const won: QueueRow[] = [];
  const seen = new Set<string>();
  const sorted = [...deals].sort((a, b) => String(b.paid_signed_at || "").localeCompare(String(a.paid_signed_at || "")));
  for (const d of sorted) {
    const id = d.provisioned_client_id;
    if (!id || seen.has(id) || !paid(d)) continue;
    seen.add(id);
    const c = byId.get(id);
    if (!real(c) || d.fully_activated_at) continue;
    won.push({ clientId: id, name: c.business_name || "Client", owner: c.owner_name, pkg: d.package, paidAt: d.paid_signed_at, dealId: d.id, kind: "won", ...(isProspectDemo(c) ? { demo: true } : {}) });
  }
  // Real client records set up by hand (no deal at all, not a Discovery Meeting (1) prospect workspace) and never activated.
  const withDeal = new Set(deals.map((x) => x.provisioned_client_id).filter(Boolean));
  const other = clients
    .filter((c) => real(c) && !c.is_demo && !withDeal.has(c.id) && !c.firm_type && !c.provisional_profile)
    .map((c) => ({ clientId: c.id, name: c.business_name || "Client", owner: c.owner_name, pkg: null, paidAt: null, dealId: null, kind: "other" as const }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...won, ...other];
}

export async function loadActivationQueue(): Promise<QueueRow[]> {
  const [{ data: deals }, { data: clients }] = await Promise.all([
    db.from("crm_deals").select("id, provisioned_client_id, paid_signed_at, pay_sign_status, fully_activated_at, package").not("provisioned_client_id", "is", null),
    db.from("clients").select("id, business_name, status, is_demo, firm_type, owner_name, provisional_profile, onboarding_stage"),
  ]);
  return activationQueue((deals || []) as QueueDeal[], (clients || []) as QueueClient[]);
}

/** Hours for a new calendar. Dec 29 2026 (Niko): every calendar starts open 24/7; people narrow it in My calendar → Settings. */
export const BUSINESS_HOURS = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) =>
  [d, { enabled: true, start: "00:00", end: "23:59" }]));

/** A person's calendar and booking link in a firm: the existing one, or a new one (open 24/7). Returns its link name. */
export async function ensureFirmCalendar(a: { clientId: string; userId: string; name: string; timezone?: string | null }): Promise<string | null> {
  const { data: cal } = await db.from("firm_bdr_calendars").select("id, booking_slug").eq("client_id", a.clientId).eq("user_id", a.userId).eq("is_template", false).limit(1).maybeSingle();
  if (cal) return cal.booking_slug || null;
  const first = (a.name || "").trim().split(/\s+/)[0] || "Calendar";
  const { data: made } = await db.from("firm_bdr_calendars").insert({
    client_id: a.clientId, user_id: a.userId, name: `${first}'s Calendar`, availability: BUSINESS_HOURS,
    timezone: a.timezone || "America/Los_Angeles", booking_title: "Book a meeting",
  }).select("booking_slug").single();
  return made?.booking_slug || null;
}

/** After a team invite inside a firm account: salespeople and the owner get a calendar. Never blocks the invite. */
export async function calendarForInvitee(position: string | null | undefined, userId: string | null | undefined, name: string, sells = false, forClient?: string): Promise<void> {
  // Dec 31 2026: go-live runs from NewLight admin (no firm scope), so it passes the firm id.
  const clientId = forClient || getAccountScope()?.clientId;
  if (!clientId || !userId || !(sells || isSalesperson(position) || /owner/i.test(position || ""))) return;
  try {
    const { data: c } = await db.from("clients").select("timezone").eq("id", clientId).maybeSingle();
    await ensureFirmCalendar({ clientId, userId, name, timezone: c?.timezone || null });
  } catch { /* the calendar is still made on their first visit to My Calendar */ }
}

export interface GoLiveReport {
  liveStamped: "done" | "already" | "no deal" | "failed";
  invite: "sent" | "already" | "no email" | "failed";
  inviteDetail?: string;
  bookingUrl: string | null;
  welcome: "sent" | "already" | "skipped" | "failed";
  welcomeDetail?: string;
  /** Dec 31 2026 (Niko): the rest of the team gets their sign-in invite at go-live too. */
  team?: { sent: number; already: number; failed: string[] };
}

export async function goLive(a: { clientId: string; ownerName: string; ownerEmail: string; ownerPhone: string; ownerRole: string; timezone?: string | null; origin: string }): Promise<GoLiveReport> {
  const r: GoLiveReport = { liveStamped: "no deal", invite: "no email", bookingUrl: null, welcome: "skipped" };

  // 1. The deal behind this firm shows "Live · Activation Meeting (4)".
  const { data: deals } = await db.from("crm_deals").select("id, fully_activated_at").eq("provisioned_client_id", a.clientId)
    .order("paid_signed_at", { ascending: false, nullsFirst: false }).limit(1);
  const deal = deals?.[0];
  if (deal?.fully_activated_at) r.liveStamped = "already";
  else if (deal) {
    const { data, error } = await supabase.functions.invoke("mark-fully-activated", { body: { deal_id: deal.id } });
    r.liveStamped = error || data?.error ? "failed" : "done";
  }

  // 2. The owner's login.
  const email = a.ownerEmail.trim().toLowerCase();
  let userId: string | null = null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const { data: member } = await db.from("firm_team_members").select("id, user_id, status").eq("client_id", a.clientId).ilike("email", email).neq("status", "removed").maybeSingle();
    userId = member?.user_id || null;
    if (member && ["invited", "active"].includes(member.status) && member.user_id) r.invite = "already";
    else {
      const { data, error } = await supabase.functions.invoke("invite-user", {
        body: { email, role: "client_owner", client_id: a.clientId, full_name: a.ownerName || undefined, position: a.ownerRole, phone: a.ownerPhone || undefined },
      });
      if (error || data?.error) { r.invite = "failed"; r.inviteDetail = data?.error || error?.message; }
      else {
        userId = data?.user_id || null;
        r.invite = data?.invite_email_sent === false ? "failed" : "sent";
        if (data?.invite_email_sent === false) r.inviteDetail = "The account is ready but the invite email didn't send. Resend it from Positions.";
        if (member) await db.from("firm_team_members").update({ status: member.status === "active" ? "active" : "invited", invited_at: new Date().toISOString(), user_id: userId, updated_at: new Date().toISOString() }).eq("id", member.id);
      }
    }
  }

  // 3. The owner's calendar and booking link in this firm.
  if (userId) {
    const slug = await ensureFirmCalendar({ clientId: a.clientId, userId, name: a.ownerName || email.split("@")[0], timezone: a.timezone });
    if (slug) r.bookingUrl = `${a.origin}/meet/${slug}`;
  }

  // 4. One "you're live" email (once per firm).
  if (r.invite === "sent" || r.invite === "already") {
    const { data, error } = await supabase.functions.invoke("firm-welcome", { body: { client_id: a.clientId } });
    if (error || data?.error) { r.welcome = "failed"; r.welcomeDetail = data?.error || error?.message; }
    else r.welcome = data?.sent ? "sent" : data?.skipped === "already sent" ? "already" : data?.status === "failed" ? "failed" : "skipped";
    if (r.welcome === "failed" && !r.welcomeDetail) r.welcomeDetail = data?.detail;
  }

  // 5. Dec 31 2026 (Niko): everyone else on the team from Activation Meeting (4) gets their sign-in invite now,
  //    instead of someone pressing "Invite their team". Safe to repeat: already-invited people are skipped.
  if (r.invite === "sent" || r.invite === "already") {
    const t = { sent: 0, already: 0, failed: [] as string[] };
    const { data: members } = await db.from("firm_team_members").select("id, email, full_name, title, position, phone, status, user_id, sells")
      .eq("client_id", a.clientId).neq("status", "removed");
    for (const m of (members || []) as any[]) {
      if (!m.email || String(m.email).toLowerCase() === String(a.ownerEmail || "").trim().toLowerCase()) continue;
      if (["invited", "active"].includes(m.status) && m.user_id) { t.already++; continue; }
      const { data, error } = await supabase.functions.invoke("invite-user", {
        body: { email: m.email, role: inviteRoleFor(m.position), full_name: m.full_name || undefined, position: memberTitle(m), phone: m.phone || undefined, client_id: a.clientId },
      });
      if (error || data?.error || data?.invite_email_sent === false) { t.failed.push(m.full_name || m.email); if (error || data?.error) continue; }
      else t.sent++;
      const uid = data?.user_id || m.user_id || null;
      await db.from("firm_team_members").update({ status: m.status === "active" ? "active" : "invited", invited_at: new Date().toISOString(), user_id: uid, updated_at: new Date().toISOString() }).eq("id", m.id);
      await calendarForInvitee(m.position, uid, m.full_name || m.email, !!m.sells, a.clientId);
    }
    r.team = t;
  }
  return r;
}
