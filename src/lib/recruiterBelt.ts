// Recruiter belt numbers and lists (Dec 30 2026, Niko): starts from NewLight's belt for the shared stops (calls,
// callbacks, booked, reminders, meetings, no-shows — all read from the firm's own tables inside the account) and
// replaces the stops that mean something else for a recruiter: leads (signal leads moved into the Dialer today),
// form2 (intakes today), setup (setup / OK to share today), form3 (hiring firms waiting on agreement + payment), won.
import { supabase } from "@/integrations/supabase/client";
import { iso, loadBelt, ok, ptMidnight, type BeltData } from "@/lib/liveBelt";
import { loadStopList, type StopRow } from "@/lib/beltLists";

const db = supabase as any;
const DAY = 86400_000;
const time = (s: string) => new Date(s).toLocaleString([], { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", minute: "2-digit" });
const nameOf = (l: any) => l?.business_name || l?.owner_name || "Lead";
const phoneOf = (l: any) => l?.owner_direct_phone || l?.phone || null;
const at = (r: any, k: string) => (r?.[k]?.at ? String(r[k].at) : null);
/** When a hiring firm became Won: the later of the agreement and payment ticks. */
export const wonAt = (rec: Record<string, any> | null | undefined): string | null => {
  const a = at(rec, "agreement_signed"), p = at(rec, "payment_received");
  return a && p ? (a > p ? a : p) : null;
};
/** A Hot hiring firm still missing the agreement or the payment. */
export const waitingOnPaperwork = (l: { signal_lane?: string | null; pipeline_stage?: string | null; close_record?: any }) =>
  l.signal_lane !== "candidate" && l.pipeline_stage === "hot" && !wonAt(l.close_record);

async function formKinds(): Promise<Map<string, string>> {
  const { data } = await db.from("firm_forms").select("id, kind");
  return new Map(((data || []) as any[]).map((f) => [f.id, f.kind]));
}

export async function loadRecruiterBelt(repUserId?: string): Promise<BeltData> {
  const now = new Date();
  const S = iso(ptMidnight(now)), E = iso(ptMidnight(now, 1));
  const by = (q: any, col: string) => (repUserId ? q.eq(col, repUserId) : q);
  const [base, newLeads, subs, kinds, hot, won] = await Promise.all([
    loadBelt(repUserId),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("lead_source", "signal").gte("created_at", S).lt("created_at", E), "user_id").then(ok),
    by(db.from("firm_form_submissions").select("form_id, lead_id").gte("created_at", S).lt("created_at", E), "filled_by").then(ok),
    formKinds(),
    by(db.from("nl_bdr_leads").select("id, signal_lane, pipeline_stage, close_record, updated_at").is("released_at", null).eq("pipeline_stage", "hot").limit(1000), "user_id").then(ok),
    by(db.from("nl_bdr_leads").select("id, signal_lane, close_record, updated_at").eq("pipeline_stage", "won").gte("updated_at", iso(new Date(now.getTime() - 3 * DAY))).limit(1000), "user_id").then(ok),
  ]);
  const kindCount = (ks: string[]) => ((subs as any).data || []).filter((s: any) => ks.includes(kinds.get(s.form_id) || "")).length;
  const waiting = ((hot as any).data || []).filter(waitingOnPaperwork);
  const waitingLate = waiting.filter((l: any) => Date.parse(l.updated_at) < now.getTime() - 7 * DAY).length;
  const wonToday = ((won as any).data || []).filter((l: any) => {
    const w = l.signal_lane === "candidate" ? l.updated_at : wonAt(l.close_record) || l.updated_at;
    return w >= S && w < E;
  }).length;
  return {
    ...base,
    leads: { n: (newLeads as any).count ?? 0, sub: "moved into your Dialer today" },
    dial: { ...base.dial, sub: (base.dial?.n ?? 0) ? "calls made today" : "no calls yet today" },
    form2: { n: kindCount(["discovery", "candidate_intake"]), sub: "intakes filled today" },
    setup: { n: kindCount(["onboarding", "candidate_onboarding"]), sub: "setups or OKs filled today" },
    form3: { n: waiting.length, sub: "hiring firms waiting", late: waitingLate, lateLabel: "waiting 7+ days" },
    won: { n: wonToday, sub: "won or placed today" },
  };
}

export async function loadRecruiterStopList(stop: string, repUserId?: string): Promise<StopRow[]> {
  const now = new Date();
  const S = iso(ptMidnight(now)), E = iso(ptMidnight(now, 1));
  const by = (q: any, col: string) => (repUserId ? q.eq(col, repUserId) : q);
  const leadCols = "id, business_name, owner_name, phone, owner_direct_phone, signal_lane, pipeline_stage, firm_step, close_record, created_at, updated_at, why_now";
  if (stop === "leads") {
    const { data } = ok(await by(db.from("nl_bdr_leads").select(leadCols).eq("lead_source", "signal").gte("created_at", S).lt("created_at", E).order("created_at", { ascending: false }).limit(300), "user_id"));
    return ((data || []) as any[]).map((l) => ({ key: l.id, title: nameOf(l), detail: l.why_now || undefined, when: time(l.created_at),
      state: l.signal_lane === "candidate" ? "Advisor" : l.signal_lane === "ma" ? "M&A firm" : "Hiring firm", tone: "info" as const, leadId: l.id, phone: phoneOf(l) }));
  }
  if (stop === "form2" || stop === "setup") {
    const want = stop === "form2" ? ["discovery", "candidate_intake"] : ["onboarding", "candidate_onboarding"];
    const [{ data: subs }, kinds] = await Promise.all([by(db.from("firm_form_submissions").select("id, form_id, lead_id, contact_name, created_at").gte("created_at", S).lt("created_at", E).order("created_at", { ascending: false }), "filled_by").then(ok), formKinds()]);
    const rows = ((subs || []) as any[]).filter((s) => want.includes(kinds.get(s.form_id) || ""));
    const ids = rows.map((r) => r.lead_id).filter(Boolean);
    const { data: ls } = ids.length ? ok(await db.from("nl_bdr_leads").select(leadCols).in("id", ids)) : { data: [] };
    return rows.map((r) => { const l = (ls as any[]).find((x) => x.id === r.lead_id); const k = kinds.get(r.form_id);
      return { key: r.id, title: l ? nameOf(l) : r.contact_name || "Lead", when: time(r.created_at), state: k === "discovery" ? "Job intake" : k === "candidate_intake" ? "Advisor intake" : k === "onboarding" ? "New client setup" : "OK to share", tone: "ok" as const, leadId: r.lead_id, phone: phoneOf(l) }; });
  }
  if (stop === "form3") {
    const { data } = ok(await by(db.from("nl_bdr_leads").select(leadCols).is("released_at", null).eq("pipeline_stage", "hot").order("updated_at").limit(500), "user_id"));
    return ((data || []) as any[]).filter(waitingOnPaperwork).map((l) => {
      const need = [!at(l.close_record, "agreement_signed") && "signed fee agreement", !at(l.close_record, "payment_received") && "first payment"].filter(Boolean).join(" + ");
      const late = Date.parse(l.updated_at) < now.getTime() - 7 * DAY;
      return { key: l.id, title: nameOf(l), detail: l.firm_step || undefined, state: `Needs ${need}`, tone: late ? "late" as const : "info" as const, leadId: l.id, phone: phoneOf(l) };
    });
  }
  if (stop === "won") {
    const { data } = ok(await by(db.from("nl_bdr_leads").select(leadCols).eq("pipeline_stage", "won").gte("updated_at", iso(new Date(now.getTime() - 3 * DAY))).limit(500), "user_id"));
    return ((data || []) as any[]).filter((l) => { const w = l.signal_lane === "candidate" ? l.updated_at : wonAt(l.close_record) || l.updated_at; return w >= S && w < E; })
      .map((l) => ({ key: l.id, title: nameOf(l), state: l.signal_lane === "candidate" ? "Placed" : "Won (signed + paid)", tone: "ok" as const, leadId: l.id }));
  }
  return loadStopList(stop, repUserId);
}
