import { supabase } from "@/integrations/supabase/client";
import { TRACKED, WORKED, fetchRows, loadSalesmen, overdueEvents } from "@/lib/salesBoard";
import { behindPace, iso, ok, pt, ptMidnight, ymd } from "@/lib/liveBelt";

/**
 * Admin Dashboard live belt → tap a stop → today's list for that stop (Dec 9 2026).
 * Same rules as the belt's numbers (src/lib/liveBelt.ts). Each row says who, which salesman, when and its state;
 * "Open" opens the lead's profile (log the outcome, rebook, see Forms) or the client file; "Call" dials the lead.
 */
export interface StopRow {
  key: string; title: string; detail?: string; when?: string; who?: string | null;
  state?: string; tone?: "late" | "ok" | "info";
  leadId?: string | null; href?: string; phone?: string | null;
}

const db = supabase as any;
const H = 3600_000;
const BOOKED_SOURCES = ["booking_form", "round_robin", "external_booking"];
const time = (s: string) => new Date(s).toLocaleString([], { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", minute: "2-digit" });
const dateTime = (s: string) => new Date(s).toLocaleString([], { timeZone: "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const hoursAgo = (s: string) => { const h = Math.floor((Date.now() - Date.parse(s)) / H); return h < 1 ? "under 1h" : h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`; };

async function names(ids: (string | null | undefined)[]) {
  const u = Array.from(new Set(ids.filter(Boolean))) as string[];
  if (!u.length) return new Map<string, string>();
  const { data } = await db.from("employee_profiles").select("user_id, full_name").in("user_id", u);
  return new Map<string, string>(((data || []) as any[]).map((p) => [p.user_id, p.full_name]));
}
async function leads(ids: (string | null | undefined)[]) {
  const u = Array.from(new Set(ids.filter(Boolean))) as string[];
  if (!u.length) return new Map<string, any>();
  const rows: any[] = [];
  for (let i = 0; i < u.length; i += 200) {
    const { data } = ok(await db.from("nl_bdr_leads").select("id, business_name, owner_name, phone, owner_direct_phone, user_id, crm_deal_id, provisioned_client_id").in("id", u.slice(i, i + 200)));
    rows.push(...(data || []));
  }
  return new Map<string, any>(rows.map((l) => [l.id, l]));
}
const phoneOf = (l: any) => l?.owner_direct_phone || l?.phone || null;
const nameOf = (l: any) => l?.business_name || l?.owner_name || "Lead";

export async function loadStopList(stop: string, repUserId?: string): Promise<StopRow[]> {
  const uid = repUserId || null;
  const now = new Date();
  const S = iso(ptMidnight(now)), E = iso(ptMidnight(now, 1)), E2 = iso(ptMidnight(now, 2)), NOW = iso(now);
  const by = (q: any, col: string) => (uid ? q.eq(col, uid) : q);

  // ── Salesman rows ──
  if (stop === "leads") {
    const { data } = ok(await by(db.from("nl_lead_auto_pull_log").select("rep_user_id, pulled, requested, cities, run_at, note")
      .gte("run_at", iso(new Date(now.getTime() - 30 * H))).order("run_at", { ascending: false }), "rep_user_id"));
    const seen = new Set<string>();
    const rows = ((data || []) as any[]).filter((r) => !seen.has(r.rep_user_id) && seen.add(r.rep_user_id));
    const nm = await names(rows.map((r) => r.rep_user_id));
    return rows.map((r) => ({
      key: r.rep_user_id, title: nm.get(r.rep_user_id) || "Salesman", who: null,
      detail: [Array.isArray(r.cities) ? r.cities.join(", ") : r.cities, r.note].filter(Boolean).join(" · ") || undefined,
      when: time(r.run_at), state: `${r.pulled ?? 0} leads`, tone: Number(r.pulled) ? "ok" : "late",
    }));
  }
  if (stop === "dial") {
    // Same day (Pacific) and pace rule as the belt.
    const men = (await loadSalesmen()).filter((m) => !uid || m.user_id === uid);
    const [counts, offs] = await Promise.all([
      Promise.all(men.map((m) => db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).eq("bdr_user_id", m.user_id).gte("dialed_at", S).lt("dialed_at", E).then(ok))),
      db.from("sales_rep_days_off").select("user_id").eq("day", ymd(now)).eq("reason", WORKED).then(ok),
    ]);
    const logged = new Set((((offs as any).data || []) as any[]).map((o) => o.user_id));
    return men.map((m, i) => {
      const calls = (counts[i] as any).count ?? 0;
      // Quota applies on a worked day: logged as worked, or at least one call made.
      const isOff = !logged.has(m.user_id) && calls === 0;
      const goal = isOff ? 0 : m.daily_call_target;
      const behind = behindPace(calls, goal, now);
      return {
        key: m.user_id, title: m.full_name,
        state: isOff ? "No dials yet today" : goal ? `${calls} / ${goal} calls${behind ? " · behind pace" : ""}` : `${calls} calls`,
        tone: isOff ? "info" : behind ? "late" : goal && calls >= goal ? "ok" : "info",
      } as StopRow;
    }).sort((a, b) => (a.tone === "late" ? 0 : 1) - (b.tone === "late" ? 0 : 1));
  }
  if (stop === "handoff") return [];

  // ── Callbacks ──
  if (stop === "callback") {
    const rows = ok(await by(db.from("nl_bdr_leads").select("id, business_name, owner_name, phone, owner_direct_phone, user_id, callback_at").is("released_at", null)
      .gte("callback_at", iso(new Date(now.getTime() - 7 * 86400_000))).lt("callback_at", E)
      .or("pipeline_stage.is.null,pipeline_stage.not.in.(won,closed_won)").order("callback_at", { ascending: false }).limit(300), "user_id")).data as any[];
    const nm = await names(rows.map((r) => r.user_id));
    return rows.sort((a, b) => (a.callback_at < NOW ? 1 : 0) - (b.callback_at < NOW ? 1 : 0) || a.callback_at.localeCompare(b.callback_at)).map((l) => {
      const passed = l.callback_at < NOW;
      return { key: l.id, title: nameOf(l), detail: l.owner_name || undefined, when: time(l.callback_at), who: nm.get(l.user_id),
        state: passed ? `Passed ${hoursAgo(l.callback_at)} ago` : "Due", tone: passed ? "late" : "info", leadId: l.id, phone: phoneOf(l) };
    });
  }

  // ── Meetings (Discovery Meeting (1), reminders, discovery, closing, extras) ──
  const MEETING_STOPS: Record<string, { kind?: string; extra?: boolean }> = {
    disc: { kind: "discovery", extra: false }, extra1: { kind: "discovery", extra: true },
    closing: { kind: "closing", extra: false }, extra2: { kind: "closing", extra: true }, remind: {}, form1: {},
  };
  if (stop in MEETING_STOPS) {
    let evs: any[];
    if (stop === "form1") {
      evs = ok(await by(db.from("bdr_calendar_events").select("id, user_id, lead_id, meeting_kind, starts_at, ends_at, created_at, attendance")
        .eq("meeting_kind", "discovery").not("lead_id", "is", null).eq("reschedule_count", 0).not("is_extra", "is", true)
        .in("source", BOOKED_SOURCES).gte("created_at", S).lt("created_at", E).order("created_at", { ascending: false }).limit(200), "user_id")).data || [];
    } else {
      const { kind, extra } = MEETING_STOPS[stop];
      const from = stop === "remind" ? S : iso(new Date(now.getTime() - 60 * 86400_000));
      const to = stop === "remind" ? E2 : E;
      const all = await fetchRows(() => {
        let q = by(db.from("bdr_calendar_events").select("id, user_id, lead_id, meeting_kind, is_extra, starts_at, ends_at, created_at, attendance, reminder_24h_sent_at, reminder_3h_sent_at")
          .in("meeting_kind", kind ? [kind] : TRACKED).not("lead_id", "is", null).gte("starts_at", from).lt("starts_at", to)
          .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)"), "user_id");
        if (kind) q = extra ? q.eq("is_extra", true) : q.not("is_extra", "is", true);
        return q.order("starts_at", { ascending: false });
      });
      if (stop === "remind") evs = all;
      else {
        const overdue = new Set((await overdueEvents(all)).map((x) => x.id));
        evs = all.filter((x) => overdue.has(x.id) || (x.starts_at >= S && x.starts_at < E));
        evs.forEach((x) => (x._overdue = overdue.has(x.id)));
      }
    }
    const [lm, nm] = await Promise.all([leads(evs.map((x) => x.lead_id)), names(evs.map((x) => x.user_id))]);
    const rows = evs.map((x) => {
      const l = lm.get(x.lead_id);
      let state = "Upcoming", tone: StopRow["tone"] = "info";
      if (stop === "form1") { state = `Meeting ${dateTime(x.starts_at)}`; tone = "ok"; }
      else if (stop === "remind") {
        const sent = [x.reminder_24h_sent_at && "24h", x.reminder_3h_sent_at && "3h"].filter(Boolean).join(" + ");
        const due3 = Date.parse(x.starts_at) - now.getTime() < 3 * H - 10 * 60_000 && Date.parse(x.created_at) < Date.parse(x.starts_at) - 3 * H - 15 * 60_000;
        state = sent ? `Sent ${sent}` : "None sent yet"; tone = due3 && !x.reminder_3h_sent_at && Date.parse(x.starts_at) > now.getTime() ? "late" : sent ? "ok" : "info";
      } else if (x._overdue) { state = "Outcome overdue"; tone = "late"; }
      else if (Date.parse(x.starts_at) < now.getTime()) { state = x.attendance === "attended" ? "Done" : "In progress / logging"; tone = "ok"; }
      return { key: x.id, title: nameOf(l), detail: l?.owner_name || undefined, when: time(stop === "form1" ? x.created_at : x.starts_at),
        who: nm.get(x.user_id), state, tone, leadId: x.lead_id, phone: phoneOf(l), _at: x.starts_at } as StopRow & { _at: string };
    });
    // Late first, then by time.
    return rows.sort((a, b) => (a.tone === "late" ? 0 : 1) - (b.tone === "late" ? 0 : 1) || String(a._at).localeCompare(String(b._at)));
  }

  // ── No-shows to rebook ──
  if (stop === "missed") {
    const outs = ok(await by(db.from("bdr_meeting_outcomes").select("lead_id, logged_at, rep_user_id, meeting_kind").eq("attendance", "no_show")
      .in("meeting_kind", ["discovery", "closing"]).gte("logged_at", iso(new Date(now.getTime() - 72 * H))).order("logged_at", { ascending: false }).limit(1000), "rep_user_id")).data as any[];
    const latest = new Map<string, any>();
    outs.forEach((o) => { if (o.lead_id && !latest.has(o.lead_id)) latest.set(o.lead_id, o); });
    const ids = Array.from(latest.keys());
    const { data: later } = ids.length ? ok(await db.from("bdr_calendar_events").select("lead_id, created_at").in("lead_id", ids).in("meeting_kind", TRACKED)
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(2000)) : { data: [] };
    const open = Array.from(latest.values()).filter((o) => !((later || []) as any[]).some((x) => x.lead_id === o.lead_id && x.created_at > o.logged_at));
    const [lm, nm] = await Promise.all([leads(open.map((o) => o.lead_id)), names(open.map((o) => o.rep_user_id))]);
    return open.map((o) => {
      const left = Math.max(0, Math.floor((Date.parse(o.logged_at) + 72 * H - now.getTime()) / H));
      const l = lm.get(o.lead_id);
      return { key: o.lead_id, title: nameOf(l), detail: o.meeting_kind === "closing" ? "Missed closing" : "Missed discovery",
        when: time(o.logged_at), who: nm.get(o.rep_user_id), state: `${left}h left to rebook`, tone: left < 24 ? "late" : "info", leadId: o.lead_id, phone: phoneOf(l) } as StopRow;
    }).sort((a, b) => (a.tone === "late" ? 0 : 1) - (b.tone === "late" ? 0 : 1));
  }

  // ── Onboarding Prep (2): filled today + expired (no Onboarding Prep (2)) ──
  if (stop === "form2") {
    const [{ data: done }, { data: exp }] = await Promise.all([
      by(db.from("crm_deals").select("id, deal_name, assigned_user, close_prep_completed_at, package").gte("close_prep_completed_at", S).lt("close_prep_completed_at", E), "assigned_user").then(ok),
      by(db.from("nl_bdr_leads").select("id, business_name, owner_name, phone, owner_direct_phone, user_id, updated_at").is("released_at", null).eq("pipeline_stage", "expired_no_close_prep").order("updated_at", { ascending: false }).limit(200), "user_id").then(ok),
    ]);
    const dealLeads = (done || []).length ? ok(await db.from("nl_bdr_leads").select("id, crm_deal_id").in("crm_deal_id", (done as any[]).map((d) => d.id))).data as any[] : [];
    const nm = await names([...(done || []).map((d: any) => d.assigned_user), ...(exp || []).map((l: any) => l.user_id)]);
    return [
      ...((exp || []) as any[]).map((l) => ({ key: `x-${l.id}`, title: nameOf(l), detail: "Won the discovery, no Onboarding Prep (2)", who: nm.get(l.user_id),
        state: "Expired — fill Onboarding Prep (2) or mark lost", tone: "late" as const, leadId: l.id, phone: phoneOf(l) })),
      ...((done || []) as any[]).map((d) => ({ key: d.id, title: d.deal_name || "Deal", detail: d.package || undefined, when: time(d.close_prep_completed_at),
        who: nm.get(d.assigned_user), state: "Onboarding Prep (2) filled", tone: "ok" as const, leadId: dealLeads.find((l) => l.crm_deal_id === d.id)?.id || null })),
    ];
  }

  // ── Pay & Sign waiting ──
  if (stop === "form3") {
    const deals = ok(await by(db.from("crm_deals").select("id, deal_name, assigned_user, pay_sign_sent_at, package, initial_fee")
      .not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
      .or("pay_sign_status.is.null,pay_sign_status.not.in.(paid_signed,no_charge)").order("pay_sign_sent_at").limit(200), "assigned_user")).data as any[];
    const dl = deals.length ? ok(await db.from("nl_bdr_leads").select("id, crm_deal_id, phone, owner_direct_phone").in("crm_deal_id", deals.map((d) => d.id))).data as any[] : [];
    const nm = await names(deals.map((d) => d.assigned_user));
    return deals.map((d) => {
      const l = dl.find((x) => x.crm_deal_id === d.id);
      const late = Date.parse(d.pay_sign_sent_at) < now.getTime() - 24 * H;
      return { key: d.id, title: d.deal_name || "Deal", detail: [d.package, d.initial_fee ? `$${Number(d.initial_fee).toLocaleString()} setup` : null].filter(Boolean).join(" · ") || undefined,
        when: time(d.pay_sign_sent_at), who: nm.get(d.assigned_user), state: `Waiting ${hoursAgo(d.pay_sign_sent_at)}`, tone: late ? "late" : "info",
        leadId: l?.id || null, phone: phoneOf(l) } as StopRow;
    });
  }

  // ── Won today + payments overdue ──
  if (stop === "won") {
    const [{ data: wonToday }, overdue] = await Promise.all([
      // Dec 18 2026: no-charge wins today count too (close_date today, no payment).
      Promise.all([
        by(db.from("crm_deals").select("id, deal_name, assigned_user, paid_signed_at, package, provisioned_client_id").gte("paid_signed_at", S).lt("paid_signed_at", E), "assigned_user").then(ok),
        by(db.from("crm_deals").select("id, deal_name, assigned_user, paid_signed_at, package, provisioned_client_id, close_date").eq("pay_sign_status", "no_charge").is("paid_signed_at", null).eq("close_date", ymd(now)), "assigned_user").then(ok),
      ]).then(([a, b]: any[]) => ({ data: [...(a.data || []), ...(b.data || []).map((d: any) => ({ ...d, paid_signed_at: null, _noCharge: true }))] })),
      uid ? Promise.resolve([]) : db.from("nl_billing_schedule").select("id, deal_id, due_date, amount, label").lt("due_date", ymd(now)).is("paid_at", null)
        .not("status", "in", "(paid,cancelled,waived)").order("due_date").limit(200).then((r: any) => ok(r).data || []),
    ]);
    const odDeals = (overdue as any[]).length ? ok(await db.from("crm_deals").select("id, deal_name, provisioned_client_id, assigned_user").in("id", (overdue as any[]).map((o) => o.deal_id))).data as any[] : [];
    const nm = await names([...(wonToday || []).map((d: any) => d.assigned_user), ...odDeals.map((d) => d.assigned_user)]);
    return [
      ...(overdue as any[]).map((o) => {
        const d = odDeals.find((x) => x.id === o.deal_id);
        const days = Math.max(1, Math.floor((Date.now() - Date.parse(`${o.due_date}T12:00:00`)) / 86400_000));
        return { key: `p-${o.id}`, title: d?.deal_name || "Client", detail: `${o.label || "Payment"} · $${Number(o.amount || 0).toLocaleString()}`,
          when: `Due ${o.due_date}`, who: nm.get(d?.assigned_user), state: `Overdue ${days}d`, tone: "late" as const,
          href: d?.provisioned_client_id ? `/admin/won-clients/${d.provisioned_client_id}` : undefined };
      }),
      ...((wonToday || []) as any[]).map((d) => ({ key: d.id, title: d.deal_name || "Client", detail: d.package || undefined, when: d.paid_signed_at ? time(d.paid_signed_at) : "Today",
        who: nm.get(d.assigned_user), state: d._noCharge ? "Won · no charge" : "Won", tone: "ok" as const, href: d.provisioned_client_id ? `/admin/won-clients/${d.provisioned_client_id}` : undefined })),
    ];
  }
  return [];
}
