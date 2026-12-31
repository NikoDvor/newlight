// Admin AI Growth Advisor → Today (Dec 26 2026, Niko): "everything done by the NewLight team or automatically".
// One row per live firm: what NewLight still has to set up (ticked automatically from live data, a few ticked by
// hand), alerts from inside the firm, and this week's usage. Rules in src/lib/firmSetupBoard.ts (tested).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Circle, RefreshCw, Wrench } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { firmAlerts, isPullDay, setupItems, setupProgress, type FirmAlert, type FirmFacts, type SetupItem } from "@/lib/firmSetupBoard";
import { isSalesperson } from "@/lib/firmModules";

const db = supabase as any;
const DRAFT = "firm-form-4";
interface Row { id: string; name: string; draftId: string | null; form: any; items: SetupItem[]; alerts: FirmAlert[]; facts: FirmFacts; itMail: string | null; owner: string | null }

const by = <T,>(rows: T[] | null | undefined, key: (r: T) => string) => {
  const m = new Map<string, T[]>();
  for (const r of rows || []) { const k = key(r); m.set(k, [...(m.get(k) || []), r]); }
  return m;
};

export function FirmSetupBoard() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { user } = useWorkspace();
  const [mine, setMine] = useState(false);

  const load = async () => {
    setBusy(true);
    const now = new Date();
    const since90 = new Date(now.getTime() - 90 * 86400000).toISOString();
    const since7 = new Date(now.getTime() - 7 * 86400000).toISOString();
    const { data: firms } = await db.from("clients").select("id, business_name, firm_type, active_steps, is_demo, timezone, nl_owner_id, status").not("firm_type", "is", null).neq("firm_type", "agency");
    // Dec 30 2026 (Niko): archived firms (old tests) leave the setup board.
    const live = (firms || []).filter((f: any) => !f.is_demo && f.status !== "archived");
    const ids = live.map((f: any) => f.id);
    if (!ids.length) { setRows([]); setBusy(false); return; }
    const q = (t: string, cols: string, f?: (x: any) => any) => { let x = db.from(t).select(cols).in("client_id", ids); if (f) x = f(x); return x.limit(50000); };
    const [br, team, logins, cals, appr, cs, leads, nums, srcs, feeds, chans, train, intake, mon, sup, calls, drafts, sponsors, rec, sig, checkins] = await Promise.all([
      q("client_branding", "client_id, logo_url, dashboard_logo_url, app_domain"),
      q("firm_team_members", "client_id, full_name, user_id, invited_at, status, position, sells, meeting_room_url", (x) => x.neq("status", "removed")),
      q("firm_login_log", "client_id, user_id, signed_in_at", (x) => x.gte("signed_in_at", since90)),
      q("firm_bdr_calendars", "client_id, user_id, is_template"),
      q("firm_marketing_approvals", "client_id, status, in_library, submitted_at, archived"),
      q("firm_compliance_settings", "client_id, dnc_registry_checked_on, a2p_status, dialer_settings, disclosures, sending_domain, sending_domain_status, sending_domain_records"),
      q("firm_nl_bdr_leads", "client_id, created_at", (x) => x.is("released_at", null)),
      q("voice_numbers", "client_id"),
      q("firm_intake_sources", "client_id, last_received_at, active"),
      q("firm_crm_feeds", "client_id, last_status, active"),
      q("firm_channel_profiles", "client_id"),
      q("firm_training_items", "client_id"),
      q("firm_lead_intake", "client_id", (x) => x.eq("status", "review")),
      q("firm_monitor_items", "client_id, due_at", (x) => x.eq("status", "open").lt("due_at", now.toISOString())),
      q("support_requests", "client_id, status", (x) => x.not("status", "in", "(answered,closed,resolved,done)")),
      q("firm_bdr_call_outcomes", "client_id", (x) => x.gte("logged_at", since7)),
      q("activation_drafts", "id, client_id, form_data", (x) => x.eq("draft_name", DRAFT)),
      db.from("nl_plan_sponsors").select("id", { count: "exact", head: true }),
      q("firm_recruiter_settings", "client_id, claude_pull_enabled, dialing_days"),
      // Dec 30 2026: order must match the names above (rec, sig, checkins) — sig is the lead pool, checkins the service meetings.
      q("firm_lead_pool", "client_id, tier, created_at, last_signal_at, closed_reason, closed_at", (x) => x.eq("source", "signal").or(`created_at.gte.${new Date(now.getTime() - 86400000).toISOString()},closed_at.gte.${new Date(now.getTime() - 86400000).toISOString()},last_signal_at.gte.${new Date(now.getTime() - 86400000).toISOString().slice(0, 10)}`)),
      q("bdr_calendar_events", "client_id, user_id, starts_at", (x) => x.eq("meeting_kind", "service").order("starts_at", { ascending: false })),
    ]);
    const conns = await Promise.all(ids.map((id: string) => db.rpc("firm_crm_connection_status", { p_client_id: id }).then((r: any) => [id, r.data || []])));
    const C = new Map<string, any[]>(conns as any);
    const B = by(br.data, (r: any) => r.client_id), T = by(team.data, (r: any) => r.client_id), L = by(logins.data, (r: any) => r.client_id);
    const K = by(cals.data, (r: any) => r.client_id), A = by(appr.data, (r: any) => r.client_id), S = by(cs.data, (r: any) => r.client_id);
    const LD = by(leads.data, (r: any) => r.client_id), N = by(nums.data, (r: any) => r.client_id), I = by(srcs.data, (r: any) => r.client_id);
    const F = by(feeds.data, (r: any) => r.client_id), CH = by(chans.data, (r: any) => r.client_id), TR = by(train.data, (r: any) => r.client_id);
    const IN = by(intake.data, (r: any) => r.client_id), M = by(mon.data, (r: any) => r.client_id), SU = by(sup.data, (r: any) => r.client_id);
    const CA = by(calls.data, (r: any) => r.client_id), D = by(drafts.data, (r: any) => r.client_id);
    const feedLoaded = (sponsors.count || 0) > 0;
    const RS = by(rec?.data, (r: any) => r.client_id), SG = by(sig?.data, (r: any) => r.client_id);
    const day1 = now.getTime() - 86400000;
    const out: Row[] = live.map((f: any) => {
      const b: any = (B.get(f.id) || [])[0] || {}; const s: any = (S.get(f.id) || [])[0] || {};
      const d: any = (D.get(f.id) || [])[0]; const form = d?.form_data?.firm4 || {};
      const tm = T.get(f.id) || []; const lg = L.get(f.id) || [];
      const signed = new Set(lg.map((x: any) => x.user_id));
      const sellers = tm.filter((m: any) => m.sells || isSalesperson(m.position));
      const sellerIds = new Set(sellers.map((m: any) => m.user_id).filter(Boolean));
      const calUsers = new Set((K.get(f.id) || []).filter((c: any) => !c.is_template).map((c: any) => c.user_id));
      const ap = (A.get(f.id) || []).filter((x: any) => !x.archived);
      const conn = C.get(f.id) || []; const fd = (F.get(f.id) || []).filter((x: any) => x.active !== false);
      const errOf = (st: any) => (st && /error|fail|401|403|invalid|denied/i.test(String(st)) ? String(st) : null);
      const crmError = conn.map((c: any) => errOf(c.last_status)).find(Boolean) || fd.map((x: any) => errOf(x.last_status)).find(Boolean) || null;
      const ds = s.dialer_settings || {};
      // Only the firm's own people count: NewLight staff opening the account are logged too, but aren't the firm using it.
      const teamIds = new Set(tm.map((m: any) => m.user_id).filter(Boolean));
      const lastSignIn = lg.filter((x: any) => teamIds.has(x.user_id)).map((x: any) => x.signed_in_at).sort().pop() || null;
      const facts: FirmFacts = {
        firmType: f.firm_type, sells: (f.active_steps || []).includes(3), now,
        logo: !!(b.logo_url || b.dashboard_logo_url), teamTotal: tm.length, teamInvited: tm.filter((m: any) => m.user_id || m.invited_at).length,
        teamSignedIn: tm.filter((m: any) => m.user_id && signed.has(m.user_id)).length, teamNeverSignedIn: tm.filter((m: any) => m.user_id && !signed.has(m.user_id) && m.invited_at && now.getTime() - new Date(m.invited_at).getTime() > 3 * 86400000).map((m: any) => m.full_name || "Someone"),
        sellers: sellers.length, sellerCalendars: [...sellerIds].filter((u) => calUsers.has(u)).length, sellerRooms: sellers.filter((m: any) => m.meeting_room_url).length,
        approvedWording: ap.filter((x: any) => ["approved", "published"].includes(x.status) && x.in_library).length,
        dncCheckedOn: s.dnc_registry_checked_on || null, leads: (LD.get(f.id) || []).length,
        texting: ds.texting?.status || s.a2p_status || null, inAppCalling: !!ds.in_app_calling, voiceNumbers: (N.get(f.id) || []).length,
        intakeSources: (I.get(f.id) || []).filter((x: any) => x.active !== false).length, intakeReceiving: (I.get(f.id) || []).filter((x: any) => x.last_received_at).length,
        currentCrm: String(form.current_crm || ""), crmConnected: conn.length > 0 || fd.length > 0, crmError,
        listings: (CH.get(f.id) || []).length, disclosures: !!String(s.disclosures || "").trim(), trainingItems: (TR.get(f.id) || []).length,
        autopilotOn: !!(ds.autopilot && (ds.autopilot.on || ds.autopilot.enabled)), sponsorFeedLoaded: feedLoaded,
        emailDomain: String(form.email_domain || s.sending_domain || ""), sendingStatus: s.sending_domain_status || null,
        dnsBy: String(form.dns_by || ""), dnsItEmail: String(form.dns_it_email || ""), appDomain: String(b.app_domain || ""),
        lookNotesOpen: !!(String(form.look_notes || "") + String(form.landing_notes || "") + String(form.other_brand_notes || "")).trim() && !form.look_notes_done, manualDone: form.setup_done || {},
        approvalsWaitingOld: ap.filter((x: any) => x.status === "in_review" && x.submitted_at && now.getTime() - new Date(x.submitted_at).getTime() > 2 * 86400000).length,
        approvalsChanges: ap.filter((x: any) => x.status === "changes_requested").length, intakeReview: (IN.get(f.id) || []).length,
        monitorOverdue: (M.get(f.id) || []).length, supportOpen: (SU.get(f.id) || []).length, lastSignIn,
        dials7: (CA.get(f.id) || []).length, leads7: (LD.get(f.id) || []).filter((x: any) => x.created_at >= since7).length,
        ...(() => {
          const r: any = (RS.get(f.id) || [])[0]; const g = SG.get(f.id) || [];
          const fresh = g.filter((x: any) => new Date(x.created_at).getTime() >= day1 || (x.last_signal_at && new Date(`${x.last_signal_at}T23:59:59`).getTime() >= day1));
          return { pullOn: !!r?.claude_pull_enabled, pullDayToday: isPullDay(r?.dialing_days, now, f.timezone || undefined), signals24h: fresh.length,
            strong24h: fresh.filter((x: any) => x.tier === "A").length,
            moved24h: g.filter((x: any) => x.closed_at && new Date(x.closed_at).getTime() >= day1 && /moved/i.test(x.closed_reason || "")).length };
        })(),
      };
      // Item 5 option "email their IT person": one click opens the exact records in an email to them.
      const recs: any[] = Array.isArray(s.sending_domain_records) ? s.sending_domain_records : [];
      const itMail = form.dns_by === "their_it" && form.dns_it_email && recs.length
        ? `mailto:${encodeURIComponent(form.dns_it_email)}?subject=${encodeURIComponent(`DNS records for ${facts.emailDomain}`)}&body=${encodeURIComponent(`Hi ${form.dns_it_name || ""},\n\nPlease add these DNS records for ${facts.emailDomain} so ${f.business_name}'s meeting emails send from your own address:\n\n${recs.map((r: any) => `${r.type || r.record || ""}  ${r.name || ""}  ${r.value || ""}${r.priority ? `  (priority ${r.priority})` : ""}`).join("\n")}\n\nThank you.`)}`
        : null;
      const host = ((checkins?.data || []) as any[]).find((x) => x.client_id === f.id && x.user_id)?.user_id || null;
      return { id: f.id, name: f.business_name, draftId: d?.id || null, form: d?.form_data || null, items: setupItems(facts), alerts: firmAlerts(facts), facts, itMail, owner: f.nl_owner_id || host };
    });
    out.sort((a, b) => (b.alerts.filter((x) => x.level === "red").length - a.alerts.filter((x) => x.level === "red").length)
      || ((setupProgress(a.items).total - setupProgress(a.items).done) > 0 ? -1 : 1) - ((setupProgress(b.items).total - setupProgress(b.items).done) > 0 ? -1 : 1));
    setRows(out); setBusy(false);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Live: firms' approvals, team, help requests and lead arrivals change the board within seconds (heavy reload, so debounced).
  useLiveRefresh(() => { load(); }, ["firm_marketing_approvals", "firm_team_members", "support_requests", "firm_lead_intake", "firm_monitor_items"], { debounceMs: 8000, fallbackMs: 600_000 });

  const go = (firmId: string, to: string) => { try { sessionStorage.setItem("nl-firm-last", firmId); } catch { /* storage off */ } navigate(`/firm${to ? `/${to}` : ""}`); };
  const tick = async (r: Row, k: string, done: boolean) => {
    if (!r.draftId || !r.form) return toast.error("Open this firm's Activation Meeting (4) first");
    const setup_done = { ...(r.form.firm4?.setup_done || {}) };
    if (done) setup_done[k] = new Date().toISOString().slice(0, 10); else delete setup_done[k];
    const form_data = { ...r.form, firm4: { ...r.form.firm4, setup_done } };
    const { error } = await db.from("activation_drafts").update({ form_data }).eq("id", r.draftId);
    if (error) return toast.error(error.message);
    load();
  };

  if (!rows) return null;
  if (!rows.length) return null;
  const list = mine ? rows.filter((r) => r.owner === user?.id) : rows;
  const openSetup = rows.reduce((n, r) => n + (setupProgress(r.items).total - setupProgress(r.items).done), 0);
  const alertCount = rows.reduce((n, r) => n + r.alerts.length, 0);
  return (
    <div className="rounded-xl border border-white/10 p-4" style={{ background: "hsla(218,42%,10%,.6)" }}>
      <div className="mb-3 flex items-center gap-2">
        <Wrench className="h-4 w-4 text-sky-300" />
        <p className="text-sm font-semibold text-white">Firm setup & alerts</p>
        <span className="text-[11px] text-white/45">{openSetup} setup item{openSetup === 1 ? "" : "s"} for NewLight · {alertCount} alert{alertCount === 1 ? "" : "s"}</span>
        <label className="ml-auto inline-flex items-center gap-1 text-[11px] text-white/50"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only mine</label>
        <button onClick={load} title="Refresh" className="rounded p-1 text-white/40 hover:text-white"><RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /></button>
      </div>
      <div className="space-y-1.5">
        {mine && !list.length && <p className="py-2 text-center text-xs text-white/45">No firms are yours yet. Set the NewLight owner on a Client Overview.</p>}
        {list.map((r) => {
          const p = setupProgress(r.items); const isOpen = open === r.id;
          const red = r.alerts.some((a) => a.level === "red");
          return (
            <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.02]">
              <button onClick={() => setOpen(isOpen ? null : r.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
                {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-white/40" /> : <ChevronRight className="h-3.5 w-3.5 text-white/40" />}
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{r.name}</span>
                {r.alerts.length > 0 && <span className={`rounded-full px-2 py-0.5 text-[10px] ${red ? "bg-rose-500/20 text-rose-200" : "bg-amber-500/15 text-amber-200"}`}>{r.alerts.length} alert{r.alerts.length > 1 ? "s" : ""}</span>}
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${p.done === p.total ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white/70"}`}>Setup {p.done}/{p.total}</span>
                <span className="hidden text-[10px] text-white/40 sm:inline">{r.facts.lastSignIn ? `Last sign-in ${new Date(r.facts.lastSignIn).toLocaleDateString()}` : "No sign-ins"} · {r.facts.dials7} calls · {r.facts.leads7} leads this week</span>
              </button>
              {isOpen && (
                <div className="grid gap-3 border-t border-white/10 px-3 py-3 md:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-[10px] uppercase tracking-wider text-white/40">NewLight sets up</p>
                    <ul className="space-y-1">
                      {r.items.map((i) => (
                        <li key={i.k} className="flex items-start gap-2 text-[12px]">
                          {i.done ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />}
                          <span className="min-w-0 flex-1">
                            <button onClick={() => go(r.id, i.to)} className={`text-left hover:underline ${i.done ? "text-white/45" : "text-white/85"}`}>{i.title}</button>
                            {i.note && <span className="ml-1.5 text-[10px] text-white/40">{i.note}</span>}
                          </span>
                          {i.k === "email_domain" && !i.done && r.itMail && <a href={r.itMail} className="shrink-0 text-[10px] text-sky-300 underline">Email records to IT</a>}
                          {i.manual && <button onClick={() => tick(r, i.k, !i.done)} className="shrink-0 text-[10px] text-white/45 underline">{i.done ? "Undo" : "Mark done"}</button>}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[10px] uppercase tracking-wider text-white/40">Alerts</p>
                    {r.alerts.length ? (
                      <ul className="space-y-1">
                        {r.alerts.map((a) => (
                          <li key={a.k}><button onClick={() => go(r.id, a.to)} className={`flex items-start gap-1.5 text-left text-[12px] hover:underline ${a.level === "red" ? "text-rose-200" : "text-amber-200/90"}`}>
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{a.text}</button></li>
                        ))}
                      </ul>
                    ) : <p className="text-[12px] text-white/40">Nothing wrong right now.</p>}
                    <p className="mt-3 text-[10px] text-white/35">Only the firm does: approving marketing, its own registry and CRM logins (done with them on a call), and its daily work.</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
