import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Mail, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { Button } from "@/components/ui/button";
import { PAPERWORK_LABEL, loadSalesmanFile, loadSalesmanList, type SalesmanFile, type SalesmanRow } from "@/lib/salesmanFile";
import { useLiveRefresh, useLiveVersion } from "@/hooks/useLiveRefresh";
import { useAdminZoomConnections } from "@/lib/zoomConnection";
import { AddDialog } from "@/pages/admin/AdminContractors";
import { useWorkspace } from "@/contexts/WorkspaceContext";

/**
 * Team → Salesmen (Dec 9 2026): every salesman and one file each — role, contact, quota, today and this week,
 * career numbers, pay owed and paid, paperwork and W-9, recordings, training progress, cities and days worked.
 * Sales side only. Deeper pages are linked (Commissions, Contractor Paperwork, Recordings, Statistics).
 */
const usd = (n: number) => `$${Math.round(n || 0).toLocaleString()}`;
const day = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString() : "—");
const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const h2 = "text-xs font-semibold uppercase tracking-wider text-white/45 mb-2";
const linkCls = "text-xs text-sky-300 hover:underline";
const initials = (n: string) => n.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export default function AdminSalesmen() {
  const { userId } = useParams<{ userId?: string }>();
  return userId ? <FileView userId={userId} /> : <ListView />;
}

function Spin() { return <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>; }

function ListView() {
  const [rows, setRows] = useState<SalesmanRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const zoom = useAdminZoomConnections();
  const { user } = useWorkspace();
  // The one place a salesman is added: login invite + contractor paperwork + commission terms together.
  const [adding, setAdding] = useState(false);
  const [addCtx, setAddCtx] = useState<{ states: any[]; hires: any[] } | null>(null);
  const openAdd = async () => {
    const db = supabase as any;
    const [s, h] = await Promise.all([
      db.from("nl_contractor_states").select("*").order("state_name"),
      db.from("nl_contractor_hires").select("*").order("created_at", { ascending: false }),
    ]);
    if (s.error || h.error) { toast.error((s.error || h.error).message); return; }
    setAddCtx({ states: s.data ?? [], hires: h.data ?? [] });
    setAdding(true);
  };
  useEffect(() => { loadSalesmanList().then(setRows).catch(() => { setFailed(true); setRows([]); }); }, []);
  useLiveRefresh(() => { loadSalesmanList().then(setRows).catch(() => {}); }, ["crm_deals", "nl_commission_entries", "nl_contractor_hires"]);
  // Only people on the sales board are salesmen; everyone else (owner, service staff, past reps) is one click away.
  const hiddenN = (rows || []).filter((r) => r.show_on_sales_board === false).length;
  const shown = (rows || []).filter((r) => showHidden || r.show_on_sales_board !== false);
  return (
    <div className="space-y-5">
      <NewLightHero title="Salesmen" subtitle="One file per salesman: pay, paperwork, recordings, numbers and training" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-white/50">Adding a salesman sends their login invite and their paperwork in one step.</p>
        <Button onClick={openAdd}><Plus className="mr-1.5 h-4 w-4" /> Add salesman</Button>
      </div>
      {adding && addCtx && (
        <AddDialog states={addCtx.states} userId={user?.id} existing={addCtx.hires} prefill={null}
          onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); loadSalesmanList().then(setRows).catch(() => {}); }} />
      )}
      {rows && !failed && hiddenN > 0 && (
        <button onClick={() => setShowHidden((v) => !v)} className="text-xs text-sky-300 hover:underline">
          {showHidden ? "Hide people not on the sales team" : `Show ${hiddenN} not on the sales team`}
        </button>
      )}
      {!rows ? <Spin /> : failed ? <p className={`${card} text-center text-sm text-red-300`}>Couldn't load the salesmen. Try again in a moment.</p> : shown.length === 0 ? <p className={`${card} text-center text-sm text-white/45`}>No salesmen yet.</p> : (
        <div className={`${card} overflow-x-auto p-0`}>
          <table className="w-full text-sm">
            <thead className="text-xs text-white/40"><tr>
              <th className="p-3 text-left font-medium">Salesman</th><th className="px-3 text-left font-medium">Role</th>
              <th className="px-3 text-left font-medium">Paperwork</th><th className="px-3 text-left font-medium">Zoom</th><th className="px-3 text-right font-medium">Won</th>
              <th className="p-3 text-right font-medium">Commission owed</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.user_id} className="border-t border-white/5 hover:bg-white/[0.03]">
                  <td className="p-3"><Link to={`/admin/salesmen/${r.user_id}`} className="font-medium text-white hover:underline">{r.full_name}</Link>
                    <p className="text-xs text-white/40">{r.email || ""}{r.show_on_sales_board === false ? " · not on the sales team" : ""}</p></td>
                  <td className="px-3 text-white/70">{r.roles.join(", ") || r.job_title || "—"}</td>
                  <td className="px-3 text-white/70">{PAPERWORK_LABEL[r.paperwork] || r.paperwork}{["invited", "active"].includes(r.paperwork) && !r.w9 ? <span className="text-amber-300"> · no W-9</span> : null}</td>
                  <td className="px-3 text-white/70">{zoom[r.user_id] ? <span className="text-emerald-300">Connected{zoom[r.user_id].zoom_email ? ` (${zoom[r.user_id].zoom_email})` : ""}</span> : "Company Zoom"}</td>
                  <td className="px-3 text-right text-white">{r.wins}</td>
                  <td className="p-3 text-right text-white">{r.commission_eligible === false ? <span className="text-white/40">No commission</span> : usd(r.owed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ k, v, tone }: { k: string; v: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-[11px] text-white/45">{k}</p>
      <p className={`text-lg font-semibold ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-red-300" : "text-white"}`}>{v}</p>
    </div>
  );
}

function FileView({ userId }: { userId: string }) {
  const [f, setF] = useState<SalesmanFile | null>(null);
  const [quota, setQuota] = useState("");
  const [busy, setBusy] = useState(false);
  const zoom = useAdminZoomConnections()[userId];
  const reload = () => loadSalesmanFile(userId).then((x) => { setF(x); setQuota(String(x.profile?.daily_call_target ?? "")); }).catch(() => toast.error("Couldn't load this salesman"));
  useEffect(() => { setF(null); reload(); }, [userId]); // eslint-disable-line
  useLiveRefresh(reload, ["nl_bdr_dial_log", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_commission_entries", "nl_contractor_hires", "sales_rep_days_off"]);

  if (!f) return <Spin />;
  if (!f.profile) return <p className="p-6 text-sm text-white/50">Salesman not found.</p>;
  const p = f.profile;
  const saveQuota = async () => {
    const n = Math.round(Number(quota));
    if (!quota.trim() || !Number.isFinite(n) || n < 1 || n > 2000) return toast.error("Enter a daily call quota from 1 to 2,000");
    setBusy(true);
    const { error } = await (supabase as any).from("employee_profiles").update({ daily_call_target: Math.round(n) }).eq("user_id", userId);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Daily call quota saved"); reload();
  };
  const onBoard = p.show_on_sales_board !== false;
  const earns = p.commission_eligible !== false;
  const toggleCommission = async () => {
    setBusy(true);
    const { error } = await (supabase as any).from("employee_profiles").update({ commission_eligible: !earns }).eq("user_id", userId);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(earns ? "Commission turned off" : "Commission turned on"); reload();
  };
  const toggleBoard = async () => {
    setBusy(true);
    const { error } = await (supabase as any).from("employee_profiles").update({ show_on_sales_board: !onBoard }).eq("user_id", userId);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(onBoard ? "Taken off the sales team" : "Back on the sales team"); reload();
  };
  const t = f.today, w = f.week;
  const hire = f.hire;

  return (
    <div className="space-y-4">
      <Link to="/admin/salesmen" className="inline-flex items-center gap-1 text-xs text-white/50 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> All salesmen</Link>
      <div className={`${card} flex flex-wrap items-center gap-3`}>
        <div className="grid h-11 w-11 place-items-center rounded-full bg-[hsla(211,96%,60%,.2)] font-semibold text-white">{initials(p.full_name || "?")}</div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-white">{p.full_name}</h1>
          <p className="text-xs text-white/50">{f.roles.join(", ") || p.job_title || "—"}{p.status && p.status !== "active" ? ` · ${p.status}` : ""}</p>
          <div className="mt-1 flex flex-wrap gap-3 text-xs text-white/60">
            {p.email && <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1 hover:text-white"><Mail className="h-3 w-3" />{p.email}</a>}
            {hire?.phone && <a href={`tel:${hire.phone}`} className="inline-flex items-center gap-1 hover:text-white"><Phone className="h-3 w-3" />{hire.phone}</a>}
            <span title="Whose Zoom hosts this salesman's meetings">Zoom: {zoom ? <span className="text-emerald-300">Connected{zoom.zoom_email ? ` (${zoom.zoom_email})` : ""}</span> : "Company Zoom"}</span>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <label className="text-[11px] text-white/45">Daily call quota
            <input value={quota} onChange={(e) => setQuota(e.target.value)} inputMode="numeric"
              className="mt-0.5 block h-8 w-24 rounded-lg border border-white/10 bg-white/[0.05] px-2 text-sm text-white" />
          </label>
          <Button size="sm" className="h-8" disabled={busy} onClick={saveQuota}>Save</Button>
        </div>
        <label className="flex w-full items-center gap-2 text-xs text-white/60 sm:w-auto">
          <input type="checkbox" checked={onBoard} disabled={busy} onChange={toggleBoard} />
          On the sales team (belt, quota, salesman filters)
        </label>
        <label className="flex w-full items-center gap-2 text-xs text-white/60 sm:w-auto" title="Off = never credited commission and no paperwork needed (e.g. the owner). On = needs signed paperwork and a W-9 before any payout.">
          <input type="checkbox" checked={earns} disabled={busy} onChange={toggleCommission} />
          Earns commission
        </label>
        {earns && !hire && (
          <Link to="/admin/contractors" className="w-full text-xs text-amber-300 hover:underline sm:w-auto">
            No paperwork yet — set it up in Contractor Paperwork to credit and pay their commission →
          </Link>
        )}
      </div>

      <div className={card}>
        <p className={h2}>Today and this week</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat k="Calls today" v={t.callGoal ? `${t.calls} / ${t.callGoal}` : t.calls} tone={t.callGoal && t.calls >= t.callGoal ? "good" : undefined} />
          <Stat k="Meetings this week" v={w.meetings.length} />
          <Stat k="Outcomes overdue" v={w.overdue.length} tone={w.overdue.length ? "bad" : undefined} />
          <Stat k="Callbacks today" v={t.followUps.length} />
        </div>
        <p className="mt-2 text-xs text-white/45">Lost this week: {w.lostByForm.form1} after Discovery Meeting (1) · {w.lostByForm.form2} after Onboarding Prep (2) · {w.lostByForm.form3} at Pay & Sign · {w.objections} objections logged</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className={card}>
          <div className="flex items-baseline justify-between"><p className={h2}>Career</p><Link to="/admin/statistics/reps" className={linkCls}>Close rates in Statistics →</Link></div>
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Clients won" v={f.career.wins} tone={f.career.wins ? "good" : undefined} />
            <Stat k="First meetings" v={f.career.firstMeetings} />
            <Stat k="Leads owned" v={f.career.leads.toLocaleString()} />
          </div>
          {f.territories.length > 0 && (
            <p className="mt-2 text-xs text-white/55">
              Calling now: {f.territories.filter((x) => x.status === "current").map((x) => [x.city, x.state].filter(Boolean).join(", ")).join(" · ") || "no current city"}
              <span className="text-white/40"> · {f.territories.filter((x) => x.status === "queued").length} queued · {f.territories.filter((x) => x.status === "done").length} done</span>
            </p>
          )}
        </div>
        <div className={card}>
          <div className="flex items-baseline justify-between"><p className={h2}>Pay</p><Link to="/admin/commissions" className={linkCls}>Commissions & Payouts →</Link></div>
          <div className="grid grid-cols-2 gap-2">
            <Stat k="Commission owed now" v={usd(f.commission.owed)} tone={f.commission.owed ? "bad" : undefined} />
            <Stat k="Paid out to date" v={usd(f.commission.paid)} />
          </div>
          {f.commission.pending > 0 && <p className="mt-2 text-xs text-white/55">{usd(f.commission.pending)} more clears soon (ACH, 3 business days)</p>}
          {f.commission.payouts.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-white/60">
              {f.commission.payouts.slice(0, 4).map((x) => <li key={x.id}>{day(x.sent_on)} · {usd(x.total)} · {x.method || "wire"}{x.bank_reference ? ` · ${x.bank_reference}` : ""}</li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className={card}>
          <div className="flex items-baseline justify-between"><p className={h2}>Paperwork</p><Link to="/admin/contractors" className={linkCls}>Contractor Paperwork →</Link></div>
          {!hire ? <ExampleRows note="No contractor paperwork on file. Once added it shows like this:" rows={[{ primary: "Contractor Agreement · California", secondary: "Signed Dec 2 · W-9 received Dec 3", meta: "Ready to be paid" }]} /> : (
            <>
              <p className={`text-sm ${hire.status === "ended" ? "text-red-300" : "text-white/85"}`}>
                {PAPERWORK_LABEL[hire.status] || hire.status}{hire.status === "ended" && hire.ended_at ? ` ${day(hire.ended_at)}` : ""}
                {hire.countersigned_at ? ` · countersigned ${day(hire.countersigned_at)}` : ""}{hire.work_city ? ` · works from ${hire.work_city}` : ""}
              </p>
              <p className={`text-xs ${hire.w9_received_at ? "text-emerald-300" : "text-amber-300"}`}>{hire.w9_received_at ? `W-9 received ${day(hire.w9_received_at)}` : hire.w9_requested_at ? `W-9 requested ${day(hire.w9_requested_at)}, not received` : "No W-9 yet"}</p>
              <ul className="mt-2 space-y-1 text-xs text-white/60">
                {f.signatures.map((s, i) => <li key={i}>{s.doc_title} v{s.doc_version} · signed {when(s.signed_at)}{s.ip ? ` · IP ${s.ip}` : ""}</li>)}
                {!f.signatures.length && <li>No documents signed yet.</li>}
              </ul>
            </>
          )}
        </div>
        <div className={card}>
          <div className="flex items-baseline justify-between"><p className={h2}>Recordings</p><Link to="/admin/recordings" className={linkCls}>All recordings →</Link></div>
          {f.recordings.length === 0 ? <ExampleRows note="No recordings yet:" rows={[{ primary: "Discovery · Summit Wealth Partners", meta: "Dec 3 · 42m" }]} /> : (
            <ul className="space-y-1 text-sm">
              {f.recordings.map((r) => <li key={r.id} className="flex justify-between gap-2"><span className="truncate text-white/85">{r.title || r.meeting_kind || "Meeting"}</span><span className="shrink-0 text-xs text-white/45">{when(r.started_at)}{r.duration_minutes ? ` · ${r.duration_minutes}m` : ""}</span></li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className={card}>
          <div className="flex items-baseline justify-between"><p className={h2}>Training</p><Link to="/admin/salesmen-performance" className={linkCls}>Performance & training →</Link></div>
          <p className="text-lg font-semibold text-white">{f.training.chaptersDone} / {f.training.chaptersTotal} chapters</p>
          <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full bg-emerald-400/70" style={{ width: `${f.training.chaptersTotal ? Math.round((f.training.chaptersDone / f.training.chaptersTotal) * 100) : 0}%` }} /></div>
          <p className="mt-1 text-xs text-white/45">{f.training.lastAt ? `Last finished a chapter ${when(f.training.lastAt)}` : "No chapters finished yet"}</p>
        </div>
        <div className={card}>
          <p className={h2}>Days worked (last 30 days, logged by the first dial)</p>
          <p className="text-sm text-white/80">{f.daysWorked.length ? `${f.daysWorked.length} · ${f.daysWorked.map(day).join(" · ")}` : "None yet"}</p>
        </div>
      </div>
    </div>
  );
}
