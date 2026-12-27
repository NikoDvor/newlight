// Firm Workspaces (Dec 16 2026): NewLight's vault of every firm account. Each firm is one closed row (health dot,
// name, the one line that matters); opening it shows everything: sales, team, money, compliance and why it's flagged.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Briefcase, ChevronDown, Download, Lock, Search, ShieldCheck, UserX, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { exportFirmData, offboardFirm } from "@/lib/firmOffboard";
import { supabase } from "@/integrations/supabase/client";
import { FIRM_TYPES, PACKAGES } from "@/lib/subAccountPlan";
import { firmSteps } from "@/lib/firmAdminNav";
import ProspectDemos from "@/components/ProspectDemos";
import { RecruiterAccountsCard } from "@/components/admin/RecruiterAccountsCard";
import { FLAG_ORDER, firmHealth, trend, type Flag, type FirmOverview } from "@/lib/firmHealth";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { loadNlStaff } from "@/lib/nlStaff";

const db = supabase as any;
const DOT: Record<Flag, string> = { red: "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,.8)]", yellow: "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,.7)]", green: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.6)]" };
const typeLabel = (t: string) => (t === "agency" ? "Marketing agency" : FIRM_TYPES.find((x) => x.k === t)?.l || t);
const pkgLabel = (p: string | null) => PACKAGES.find((x) => x.k === p)?.l || "—";
const usd = (n: number | null | undefined) => (n == null ? "—" : `$${Math.round(Number(n)).toLocaleString("en-US")}`);
const when = (iso: string | null) => {
  if (!iso) return "Never";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};
const box = "rounded-xl border border-white/[0.07] p-4";
const boxBg = { background: "hsla(218,42%,10%,.6)" };

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">{label}</p>
      <p className="mt-0.5 text-lg font-bold tabular-nums text-white">{value}</p>
      {sub ? <p className={`text-[11px] ${sub.startsWith("−") ? "text-red-300" : sub.startsWith("+") || sub === "new" ? "text-emerald-300" : "text-white/40"}`}>{sub}</p> : null}
    </div>
  );
}
function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className={box} style={boxBg}>
      <p className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[hsl(197,92%,68%)]/80"><Icon className="h-3.5 w-3.5" />{title}</p>
      {children}
    </div>
  );
}

export default function AdminFirmVault({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<FirmOverview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Flag | "all">("all");
  const [demos, setDemos] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { user } = useWorkspace();
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [staffNames, setStaffNames] = useState<Record<string, string>>({});
  const [mine, setMine] = useState(false);
  const doExport = async (id: string, name: string) => {
    setBusy(id);
    try { const r = await exportFirmData(id, name); toast.success(`Exported ${r.rows.toLocaleString()} rows from ${r.tables} tables`); }
    catch (e: any) { toast.error("Export failed", { description: e?.message }); }
    finally { setBusy(null); }
  };
  const doOffboard = async (id: string, name: string) => {
    const reason = window.prompt(`End access for ${name}?\n\nEveryone on their team loses access and the firm is archived. Their records are kept (compliance retention), and you can export them first.\n\nType the reason to confirm:`);
    if (!reason || !reason.trim()) return;
    setBusy(id);
    try { const r = await offboardFirm(id, reason.trim()); toast.success(`${name}: access ended (${r.members_removed} team, ${r.logins_removed} logins)`); setRows((rs) => (rs || []).filter((x) => x.id !== id)); }
    catch (e: any) { toast.error("Couldn't end access", { description: e?.message }); }
    finally { setBusy(null); }
  };

  const load = () => {
    Promise.all([db.rpc("admin_firm_overview"), db.from("clients").select("id, nl_owner_id, status").not("firm_type", "is", null),
      db.from("bdr_calendar_events").select("client_id, user_id, starts_at").eq("meeting_kind", "service").not("client_id", "is", null).order("starts_at", { ascending: false }).limit(5000)]).then(([{ data, error: e }, { data: cl }, { data: ev }]: any) => {
      if (e) { setError(e.message); return; }
      // Firms whose access was ended (archived) leave the vault; their records stay in the database.
      const gone = new Set(((cl || []) as any[]).filter((x) => x.status === "archived").map((x) => x.id));
      const all = ((data || []) as FirmOverview[]).filter((f) => !gone.has(f.id));
      // NewLight owner: the one picked on the account, else whoever runs their weekly check-in.
      const own: Record<string, string> = {};
      for (const x of (ev || []) as any[]) if (!own[x.client_id] && x.user_id) own[x.client_id] = x.user_id;
      for (const x of (cl || []) as any[]) if (x.nl_owner_id) own[x.id] = x.nl_owner_id;
      setOwners(own);
      setRows((prev) => { if (!prev && !all.some((f) => !f.is_demo)) setDemos(true); return all; }); // no paying firms yet: show the demos
    });
  };
  useEffect(() => { load(); loadNlStaff().then((st) => setStaffNames(Object.fromEntries(st.map((p) => [p.user_id, p.name])))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLiveRefresh(load, ["clients", "firm_team_members", "nl_billing_schedule", "firm_marketing_approvals"], { debounceMs: 4000, fallbackMs: 300_000 });

  const list = useMemo(() => (rows || []).map((f) => {
    const sells = firmSteps(null, f.package).includes(3);
    return { f, sells, h: firmHealth(f, sells) };
  }), [rows]);
  const shown = list
    .filter(({ f }) => demos || !f.is_demo)
    .filter(({ f }) => !mine || owners[f.id] === user?.id)
    .filter(({ h }) => only === "all" || h.flag === only)
    .filter(({ f }) => !q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => FLAG_ORDER[a.h.flag] - FLAG_ORDER[b.h.flag] || a.f.name.localeCompare(b.f.name));
  const pool = list.filter(({ f }) => demos || !f.is_demo);
  const count = (fl: Flag) => pool.filter(({ h }) => h.flag === fl).length;

  const openFirm = (id: string) => {
    try { sessionStorage.setItem("nl-firm-last", id); } catch { /* storage off */ }
    navigate("/firm");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {embedded ? <p className="text-sm text-white/55">Every client account. Live clients glow; open Overview for everything that ever happened in an account.</p> : <>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Lock className="h-5 w-5 text-[hsl(var(--nl-neon))]" />Client overview</h1>
          <p className="mt-1 text-sm text-white/50">Every client account. Open Overview for its numbers, ad spend and full live history.</p></>}
        </div>
        <button onClick={() => navigate("/admin/firm-activation")} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/5">+ Activate a firm</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search firms" className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-2 pl-9 pr-3 text-sm text-white placeholder:text-white/30 outline-none focus:border-[hsl(211,96%,60%)]/50" />
        </div>
        {(["all", "red", "yellow", "green"] as const).map((k) => (
          <button key={k} onClick={() => setOnly(k)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${only === k ? "border-[hsl(211,96%,60%)]/60 bg-[hsl(211,96%,60%)]/10 text-white" : "border-white/10 text-white/60 hover:text-white"}`}>
            {k !== "all" && <span className={`h-2 w-2 rounded-full ${DOT[k]}`} />}
            {k === "all" ? `All · ${pool.length}` : `${k[0].toUpperCase() + k.slice(1)} · ${count(k)}`}
          </button>
        ))}
        <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-white/50"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only mine</label>
        <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-white/50"><input type="checkbox" checked={demos} onChange={(e) => setDemos(e.target.checked)} />Show demos</label>
      </div>

      <RecruiterAccountsCard />
      <ProspectDemos mode="admin" />

      {error && <p className="text-sm text-red-300">{error}</p>}
      {!rows && !error && <p className="text-sm text-white/40">Opening the vault…</p>}
      {rows && !shown.length && <div className={box} style={boxBg}><p className="text-sm text-white/60">{pool.length ? "No firms match." : "No firm accounts yet. Activate one with Activation Meeting (4), or tick Show demos."}</p></div>}

      <div className="space-y-2">
        {shown.map(({ f, h, sells }) => {
          const isOpen = open === f.id;
          const headline = h.reasons[0]?.text || (sells ? `${f.sales.booked} meetings booked this month` : `Last login ${when(f.team.last_login).toLowerCase()}`);
          return (
            <div key={f.id} className={`overflow-hidden rounded-xl border transition-colors ${isOpen ? "border-[hsl(211,96%,60%)]/40" : f.is_demo ? "border-white/[0.07] hover:border-white/15" : "border-emerald-400/25 shadow-[0_0_18px_rgba(52,211,153,.12)] hover:border-emerald-400/40"}`} style={{ background: "hsla(218,42%,9%,.75)" }}>
              <button onClick={() => setOpen(isOpen ? null : f.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[h.flag]}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{f.name}{f.is_demo ? <span className="ml-2 rounded border border-white/10 px-1.5 py-0.5 text-[10px] font-normal text-white/40">demo</span> : <span className="ml-2 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">live</span>}</p>
                  <p className="truncate text-xs text-white/45">{typeLabel(f.firm_type)} · {pkgLabel(f.package)}{owners[f.id] ? ` · ${staffNames[owners[f.id]] || "owner set"}` : " · no owner"} · <span className={h.flag === "red" ? "text-red-300" : h.flag === "yellow" ? "text-amber-200" : "text-white/45"}>{headline}</span></p>
                </div>
                <span className="hidden text-xs text-white/40 sm:block">{h.reasons.length ? `${h.reasons.length} alert${h.reasons.length === 1 ? "" : "s"}` : "All clear"}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-white/40 transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-white/[0.06] px-4 pb-4 pt-3">
                  {h.reasons.length > 0 && (
                    <div className="space-y-1">
                      {h.reasons.map((r) => (
                        <p key={r.text} className={`flex items-center gap-2 text-xs ${r.flag === "red" ? "text-red-300" : "text-amber-200"}`}><AlertTriangle className="h-3.5 w-3.5 shrink-0" />{r.text}</p>
                      ))}
                    </div>
                  )}
                  <div className="grid gap-3 lg:grid-cols-2">
                    {sells && (
                      <Section icon={Briefcase} title="Sales · this month">
                        <div className="grid grid-cols-3 gap-3">
                          <Stat label="Calls" value={f.sales.dials.toLocaleString()} sub={trend(f.sales.dials, f.sales.dials_prev)} />
                          <Stat label="Booked" value={f.sales.booked} sub={trend(f.sales.booked, f.sales.booked_prev)} />
                          <Stat label="Held" value={f.sales.held} sub={f.sales.no_shows ? `${f.sales.no_shows} no-show${f.sales.no_shows === 1 ? "" : "s"}` : undefined} />
                          <Stat label="Won" value={f.sales.won} sub={trend(f.sales.won, f.sales.won_prev)} />
                          <Stat label="Won value" value={usd(f.sales.won_value)} />
                          <Stat label="Close rate" value={f.sales.with_meeting ? `${Math.round((f.sales.won_all / f.sales.with_meeting) * 100)}%` : "—"} sub="all time" />
                        </div>
                        <p className="mt-3 text-[11px] text-white/40">Last call {when(f.sales.last_call_at).toLowerCase()} · {f.sales.clients} {f.firm_type === "insurance" ? "policyholders" : f.firm_type === "recruiter" ? "candidates & hiring firms" : f.firm_type === "agency" ? "clients" : "households"}</p>
                      </Section>
                    )}
                    <Section icon={Users} title="Team">
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="People" value={f.team.total} sub={`${f.team.salespeople} selling`} />
                        <Stat label="Logged in" value={f.team.active} sub={f.team.pending ? `${f.team.pending} not set up` : undefined} />
                        <Stat label="Quiet 7+ days" value={f.team.quiet_7d} />
                      </div>
                      <p className="mt-3 text-[11px] text-white/40">Last login {when(f.team.last_login).toLowerCase()}</p>
                    </Section>
                    <Section icon={Wallet} title="Money">
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="Next payment" value={f.money.next ? usd(f.money.next.amount) : "—"} sub={f.money.next ? `due ${f.money.next.due_date.slice(5, 10).replace("-", "/")}` : "nothing scheduled"} />
                        <Stat label="Late" value={f.money.late_count ? usd(f.money.late_amount) : "$0"} sub={f.money.late_count ? `${f.money.late_count} payment${f.money.late_count === 1 ? "" : "s"}` : undefined} />
                        <Stat label="Paid to date" value={usd(f.money.paid_total)} />
                      </div>
                    </Section>
                    <Section icon={ShieldCheck} title="Compliance">
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="Waiting" value={f.compliance.waiting} sub={f.compliance.oldest_waiting_at ? `oldest ${when(f.compliance.oldest_waiting_at).toLowerCase()}` : undefined} />
                        <Stat label="Changes asked" value={f.compliance.changes_requested} />
                        <Stat label="Texting" value={<span className="text-sm">{f.compliance.a2p_status ? f.compliance.a2p_status.replace("_", " ") : "not registered"}</span>} />
                      </div>
                    </Section>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button disabled={busy === f.id} onClick={() => doExport(f.id, f.name)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/75 hover:text-white disabled:opacity-50"><Download className="h-3.5 w-3.5" />Export data</button>
                    <button disabled={busy === f.id} onClick={() => doOffboard(f.id, f.name)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 px-3 py-1.5 text-xs text-red-300/90 hover:text-red-200 disabled:opacity-50"><UserX className="h-3.5 w-3.5" />End access</button>
                    <button onClick={() => navigate(`/admin/client-overview/${f.id}`)} className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(197,92%,60%)]/40 px-3 py-1.5 text-xs font-semibold text-[hsl(197,92%,75%)] hover:text-white">Overview & history</button>
                    <button onClick={() => openFirm(f.id)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white" style={{ background: "linear-gradient(135deg, hsl(211,96%,56%), hsl(197,92%,52%))" }}>Open account<ArrowUpRight className="h-3.5 w-3.5" /></button>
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
