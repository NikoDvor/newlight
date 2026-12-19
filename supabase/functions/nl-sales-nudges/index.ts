// Sales nudges (Dec 10 2026, pg_cron). Sales side only. Each nudge is sent once (claimed in nl_speed_alerts).
//   Every 15 minutes (default):
//     A) Outcome overdue: a discovery/closing meeting ended 2h+ ago (within the last 2 days) with no outcome logged
//        → the salesman gets an in-app notification + email.
//     B) Pay & Sign never opened: the client's Pay & Sign link was sent 24h+ ago (within 72h) and never opened
//        → the client gets one friendly email with the link (email only — no texts until A2P is decided);
//          the salesman gets an in-app note that it went out.
//     C) Expired, no Onboarding Prep (2): a lead expired because the discovery happened but no Onboarding Prep (2) was filled
//        → the salesman and admin get an in-app notification (+ the salesman an email).
//   Morning (sent once a day on the first run between 7 and 11am PT; or force with mode=morning):
//     D) Admin morning summary: today's meetings, what's late, Pay & Sign waiting, overdue payments, yesterday's dials
//        → email to team@newlightgen.com + one admin notification.
// Triggered by nl-speed-alerts' cron (every 10 min) — Lovable can't add new cron jobs.
// Auth: cron secret, or admin/operator staff (for a manual run).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { cronAuthorized, requireStaff, authJson } from "../_shared/auth.ts";
import { esc, repContact, sendEmail } from "../_shared/notifySend.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MIN = 60_000, H = 60 * MIN;
const APP = "https://newlight-app.com";
const OPS_EMAIL = "team@newlightgen.com";
const TZ = "America/Los_Angeles";
const CLOSED_ENVELOPE = ["signed", "declined", "expired", "draft"];

/** Pacific offset (hours behind UTC) at instant t — US rules: PDT from 2nd Sun of March 2am to 1st Sun of Nov 2am. No Intl. */
function ptOffsetH(t: number): number {
  const y = new Date(t).getUTCFullYear();
  const nthSun = (m: number, n: number) => { const f = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - f) % 7) + 7 * (n - 1); };
  const dstStart = Date.UTC(y, 2, nthSun(2, 2), 10); // 2am PST = 10:00 UTC
  const dstEnd = Date.UTC(y, 10, nthSun(10, 1), 9);  // 2am PDT = 09:00 UTC
  return t >= dstStart && t < dstEnd ? 7 : 8;
}
/** Pacific wall-clock fields for instant t (read with getUTC*). */
const ptWall = (t: number) => new Date(t - ptOffsetH(t) * H);
/** Pacific midnight (as an instant) for the Pacific day of `d`, shifted by `offsetDays`. */
function ptMidnight(d: Date, offsetDays = 0): Date {
  const w = ptWall(d.getTime());
  const naive = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + offsetDays);
  return new Date(naive + ptOffsetH(naive + 8 * H) * H);
}
const ptDay = (d: Date) => ptWall(d.getTime()).toISOString().slice(0, 10);
const ptTime = (s: string) => new Date(s).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAuthorized(req, admin))) {
    const auth = await requireStaff(req, admin);
    if (!auth.ok) return authJson(auth, corsHeaders);
  }
  let bodyMode = "";
  try { bodyMode = String((await req.clone().json())?.mode || ""); } catch { /* no body */ }
  const mode = new URL(req.url).searchParams.get("mode") || bodyMode || "nudges";
  const now = Date.now();
  const sent: string[] = [];

  async function claim(kind: string, refId: string) {
    const { error } = await admin.from("nl_speed_alerts").insert({ kind, ref_id: refId });
    return !error; // unique (kind, ref_id): only the first run sends
  }
  async function notify(userId: string | null, title: string, message: string, linkedType: string, linkedId: string) {
    await admin.from("notifications").insert({
      recipient_user_id: userId, client_id: null, title, message, type: "sales_nudge",
      linked_type: linkedType, linked_id: linkedId, is_read: false,
    });
  }
  async function emailRep(userId: string, title: string, message: string) {
    const rep = await repContact(admin, userId);
    if (rep.email) await sendEmail(rep.email, title, `<p><b>${esc(title)}</b></p><p>${esc(message)}</p><p><a href="${APP}/employee">Open My Pipeline</a></p>`, `${title}\n\n${message}\n\n${APP}/employee`);
  }

  async function morning(): Promise<Record<string, unknown>> {
    const dayKey = ptDay(new Date(now));
    if (!(await claim("morning_summary", dayKey))) return { ok: true, skipped: "already sent today" };
    const S = ptMidnight(new Date(now)).toISOString(), E = ptMidnight(new Date(now), 1).toISOString();
    const yS = ptMidnight(new Date(now), -1).toISOString();
    const [meetings, overdueEv, cbs, waiting, payOverdue, dialsY, expired] = await Promise.all([
      admin.from("bdr_calendar_events").select("id, starts_at, meeting_kind, user_id, lead_id").not("lead_id", "is", null)
        .in("meeting_kind", ["discovery", "closing", "onboarding", "check_in"]).gte("starts_at", S).lt("starts_at", E)
        .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").order("starts_at").limit(200),
      admin.from("bdr_calendar_events").select("id").not("lead_id", "is", null).in("meeting_kind", ["discovery", "closing"])
        .gte("starts_at", new Date(now - 14 * 24 * H).toISOString()).lt("starts_at", new Date(now - 3 * H).toISOString())
        .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(1000),
      admin.from("nl_bdr_leads").select("id", { count: "exact", head: true }).gte("callback_at", S).lt("callback_at", E),
      admin.from("crm_deals").select("id, pay_sign_sent_at").not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
        .or("pay_sign_status.is.null,pay_sign_status.not.in.(paid_signed,no_charge)").limit(500),
      admin.from("nl_billing_schedule").select("id", { count: "exact", head: true }).lt("due_date", dayKey).is("paid_at", null)
        .not("status", "in", "(paid,cancelled,waived)"),
      admin.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).gte("dialed_at", yS).lt("dialed_at", S),
      admin.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("pipeline_stage", "expired_no_close_prep"),
    ]);
    // Outcomes overdue = past tracked meetings with no outcome row.
    const evIds = ((overdueEv.data || []) as any[]).map((e) => e.id);
    let overdue = 0;
    for (let i = 0; i < evIds.length; i += 200) {
      const { data } = await admin.from("bdr_meeting_outcomes").select("event_id").in("event_id", evIds.slice(i, i + 200));
      const done = new Set(((data || []) as any[]).map((o) => o.event_id));
      overdue += evIds.slice(i, i + 200).filter((id) => !done.has(id)).length;
    }
    const w = (waiting.data || []) as any[];
    const waitingLate = w.filter((d) => Date.parse(d.pay_sign_sent_at) < now - 24 * H).length;
    const ms = (meetings.data || []) as any[];
    const leadIds = Array.from(new Set(ms.map((m) => m.lead_id)));
    const { data: leads } = leadIds.length ? await admin.from("nl_bdr_leads").select("id, business_name").in("id", leadIds) : { data: [] };
    const nm = new Map(((leads || []) as any[]).map((l) => [l.id, l.business_name || "Lead"]));
    const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };
    const lines = [
      `Meetings today: ${ms.length}`,
      `Outcomes overdue: ${overdue}`,
      `Callbacks due today: ${cbs.count ?? 0}`,
      `Pay & Sign waiting: ${w.length}${waitingLate ? ` (${waitingLate} for 24h+)` : ""}`,
      `Client payments overdue: ${payOverdue.count ?? 0}`,
      `Expired, no Onboarding Prep (2): ${expired.count ?? 0}`,
      `Dials yesterday: ${dialsY.count ?? 0}`,
    ];
    const list = ms.map((m) => `${ptTime(m.starts_at)} · ${KIND[m.meeting_kind] || m.meeting_kind} · ${nm.get(m.lead_id) || "Lead"}`);
    const title = `NewLight today: ${ms.length} meeting${ms.length === 1 ? "" : "s"}, ${overdue + waitingLate + (payOverdue.count ?? 0)} late`;
    const html = `<p><b>${esc(title)}</b></p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` +
      (list.length ? `<p><b>Today's meetings (PT)</b></p><ul>${list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "") +
      `<p><a href="${APP}/admin">Open the Dashboard</a></p>`;
    await sendEmail(OPS_EMAIL, title, html, `${title}\n\n${lines.join("\n")}${list.length ? `\n\nToday's meetings (PT)\n${list.join("\n")}` : ""}\n\n${APP}/admin`);
    await notify(null, title, lines.join(" · "), "morning_summary", dayKey);
    return { ok: true, sent: ["morning_summary"] };
  }

  if (mode === "morning") return json(await morning());
  // No separate cron: the regular run sends the morning summary once, on its first run between 7 and 11am PT.
  const ptHour = ptWall(now).getUTCHours();
  if (ptHour >= 7 && ptHour < 11) {
    const m = await morning();
    if (m.sent) sent.push("morning_summary");
  }

  // A) Outcome overdue (2h after the meeting ended, within the last 2 days).
  const { data: evs } = await admin.from("bdr_calendar_events")
    .select("id, user_id, lead_id, meeting_kind, starts_at, ends_at").not("lead_id", "is", null).in("meeting_kind", ["discovery", "closing"])
    .gte("starts_at", new Date(now - 48 * H).toISOString()).lt("starts_at", new Date(now - 2 * H).toISOString())
    .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(500);
  const past = ((evs || []) as any[]).filter((e) => (Date.parse(e.ends_at || "") || Date.parse(e.starts_at) + H) + 2 * H < now && e.user_id);
  if (past.length) {
    const { data: outs } = await admin.from("bdr_meeting_outcomes").select("event_id").in("event_id", past.map((e) => e.id));
    const done = new Set(((outs || []) as any[]).map((o) => o.event_id));
    const todo = past.filter((e) => !done.has(e.id));
    const { data: leads } = todo.length ? await admin.from("nl_bdr_leads").select("id, business_name").in("id", todo.map((e) => e.lead_id)) : { data: [] };
    const nm = new Map(((leads || []) as any[]).map((l) => [l.id, l.business_name || "your lead"]));
    for (const e of todo) {
      if (!(await claim("outcome_overdue", e.id))) continue;
      const kind = e.meeting_kind === "closing" ? "closing" : "discovery";
      const title = "Log the meeting outcome";
      const msg = `Your ${kind} meeting with ${nm.get(e.lead_id) || "your lead"} at ${ptTime(e.starts_at)} PT has no outcome yet. Log it so the next step (Onboarding Prep (2) / Pay & Sign / rebook) goes out.`;
      await notify(e.user_id, title, msg, "bdr_calendar_event", e.id);
      await emailRep(e.user_id, title, msg);
      sent.push(`outcome:${e.id}`);
    }
  }

  // B) Pay & Sign sent 24h+ ago and never opened → one email to the client with the link.
  const { data: envs } = await admin.from("document_envelopes")
    .select("id, related_id, share_token, recipient_email, recipient_name, created_at, status, viewed_at")
    .eq("related_type", "crm_deal").is("viewed_at", null)
    .gte("created_at", new Date(now - 72 * H).toISOString()).lte("created_at", new Date(now - 24 * H).toISOString())
    .limit(200);
  for (const env of (envs || []) as any[]) {
    if (!env.share_token || !env.recipient_email || CLOSED_ENVELOPE.includes(String(env.status || "").toLowerCase())) continue;
    const { data: deal } = await admin.from("crm_deals").select("id, deal_name, pay_sign_status, paid_signed_at, lost_at, assigned_user").eq("id", env.related_id).maybeSingle();
    if (!deal || deal.paid_signed_at || deal.lost_at || deal.pay_sign_status === "paid_signed" || deal.pay_sign_status === "no_charge") continue;
    if (!(await claim("pay_sign_unopened", env.id))) continue;
    const link = `${APP}/pay-sign/${env.share_token}`;
    const first = String(env.recipient_name || "").split(" ")[0] || "there";
    const subject = "Your NewLight agreement is ready";
    await sendEmail(env.recipient_email, subject,
      `<p>Hi ${esc(first)},</p><p>Your NewLight agreement and payment page is ready whenever you are. It takes about two minutes:</p><p><a href="${link}">Review, pay and sign</a></p><p>Questions? Just reply to this email.</p><p>— The NewLight team</p>`,
      `Hi ${first},\n\nYour NewLight agreement and payment page is ready whenever you are. It takes about two minutes:\n${link}\n\nQuestions? Just reply to this email.\n\n— The NewLight team`);
    const { data: lead } = await admin.from("nl_bdr_leads").select("user_id, business_name").eq("crm_deal_id", deal.id).maybeSingle();
    const repId = lead?.user_id || deal.assigned_user;
    if (repId) await notify(repId, "Pay & Sign reminder sent", `${lead?.business_name || deal.deal_name || "Your client"} hadn't opened their Pay & Sign link after 24 hours, so we emailed them a reminder. A quick call helps too.`, "crm_deal", deal.id);
    sent.push(`pay_sign_unopened:${deal.id}`);
  }

  // C) Expired, no Onboarding Prep (2) (expired in the last 7 days).
  const { data: exp } = await admin.from("nl_bdr_leads")
    .select("id, user_id, business_name, owner_name").eq("pipeline_stage", "expired_no_close_prep")
    .gte("updated_at", new Date(now - 7 * 24 * H).toISOString()).limit(200);
  for (const l of (exp || []) as any[]) {
    if (!(await claim("expired_no_form2", l.id))) continue;
    const who = l.business_name || l.owner_name || "A lead";
    const msg = `${who} had their discovery meeting but no Onboarding Prep (2) was filled, so the lead expired. Fill Onboarding Prep (2) to book the closing, or mark it lost.`;
    if (l.user_id) { await notify(l.user_id, "Lead expired: no Onboarding Prep (2)", msg, "nl_bdr_lead", l.id); await emailRep(l.user_id, "Lead expired: no Onboarding Prep (2)", msg); }
    await notify(null, "Lead expired: no Onboarding Prep (2)", msg, "nl_bdr_lead", l.id);
    sent.push(`expired:${l.id}`);
  }

  return json({ ok: true, sent });
});
