// Client Overview (Dec 26 2026, Niko): one client account, everything. Headline numbers (leads, calls, meetings, wins,
// confirmed revenue, what they pay NewLight, ad spend), ad spend by campaign, and the full live history of every edit,
// website change, ad, piece of content (proposed → approved → published), sign-in, lead and message. Compliance and
// "something's wrong" alerts live in AI Growth Advisor; this page is the record. Route /admin/client-overview/:clientId.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Download, Radio, Search, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdSpendPanel } from "@/components/service/AdSpendPanel";
import { ClientSuccessPanel } from "@/components/admin/ClientSuccessPanel";
import { firmHealth, type FirmOverview } from "@/lib/firmHealth";
import { firmSteps } from "@/lib/firmAdminNav";
import { CAT_LABEL, timeline, timelineCsv, type ActivityItem, type Cat } from "@/lib/clientActivity";
import { bestRows, usd0 } from "@/lib/adSpend";
import { loadNlStaff, type NlStaff } from "@/lib/nlStaff";
import { recruiterWins } from "@/lib/weeklyReview";
import { toast } from "sonner";

const db = supabase as any;
const box = "rounded-2xl border border-white/10 bg-white/[0.02] p-4";
const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const DOT: Record<Cat, string> = { website: "bg-sky-400", ads: "bg-emerald-400", content: "bg-violet-400", sales: "bg-amber-400", clients: "bg-cyan-300", compliance: "bg-rose-400",
  team: "bg-white/60", billing: "bg-lime-300", integrations: "bg-orange-300", messages: "bg-blue-300", account: "bg-white/40" };

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className={box}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-white">{value}</p>
      {sub && <p className="text-[11px] text-white/45">{sub}</p>}
    </div>
  );
}

export default function AdminClientOverview() {
  const { clientId = "" } = useParams();
  const navigate = useNavigate();
  const [firm, setFirm] = useState<FirmOverview | null | undefined>(undefined);
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [stats, setStats] = useState({ leads: 0, leads30: 0, revenue: 0, revPending: 0, spend: 0 });
  const [limit, setLimit] = useState(1000);
  const [cat, setCat] = useState<Cat | "all">("all");
  const [q, setQ] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [staff, setStaff] = useState<NlStaff[]>([]);
  const [owner, setOwner] = useState<{ set: string | null; checkin: string | null; poc: string | null }>({ set: null, checkin: null, poc: null });
  // Dec 30 2026 (Niko): a recruiter's wins this month, hiring firms and candidates placed apart (recruiterWins).
  const [recWins, setRecWins] = useState<{ firms: number; placed: number } | null>(null);
  useEffect(() => {
    if (firm?.firm_type !== "recruiter") return;
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    db.from("firm_nl_bdr_leads").select("pipeline_stage, signal_lane, updated_at, created_at").eq("client_id", clientId).eq("pipeline_stage", "won").gte("updated_at", start.toISOString()).limit(5000)
      .then(({ data }: any) => { const r = recruiterWins(data || [], () => true); setRecWins({ firms: r.firms, placed: r.placed }); });
  }, [firm?.firm_type, clientId]);

  // NewLight's owner for this account: picked here, else whoever runs their weekly check-in.
  useEffect(() => {
    loadNlStaff().then(setStaff);
    Promise.all([
      db.from("clients").select("nl_owner_id, nl_poc_id").eq("id", clientId).maybeSingle(),
      db.from("bdr_calendar_events").select("user_id").eq("client_id", clientId).eq("meeting_kind", "service").order("starts_at", { ascending: false }).limit(1),
    ]).then(([c, e]: any[]) => setOwner({ set: c.data?.nl_owner_id || null, poc: c.data?.nl_poc_id || null, checkin: e.data?.[0]?.user_id || null }));
  }, [clientId]);
  const saveOwner = async (id: string) => {
    const { error } = await db.from("clients").update({ nl_owner_id: id || null }).eq("id", clientId);
    if (error) { toast.error("Couldn't save the owner", { description: error.message }); return; }
    setOwner((o) => ({ ...o, set: id || null })); toast.success(id ? "Assigned employee saved · the firm's alerts and to-dos go to them" : "Assigned employee cleared");
  };
  // Dec 31 2026 (Niko): the point of contact is who the firm sees as its contact (firm_team_contact); blank = the assigned employee.
  const savePoc = async (id: string) => {
    const { error } = await db.from("clients").update({ nl_poc_id: id || null }).eq("id", clientId);
    if (error) { toast.error("Couldn't save the point of contact", { description: error.message }); return; }
    setOwner((o) => ({ ...o, poc: id || null })); toast.success(id ? "Point of contact saved · the firm sees them as its contact" : "Point of contact cleared");
  };

  useEffect(() => {
    db.rpc("admin_firm_overview").then(({ data }: any) => setFirm(((data || []) as FirmOverview[]).find((f) => f.id === clientId) || null));
    const d30 = new Date(Date.now() - 30 * 86400000).toISOString();
    Promise.all([
      db.from("firm_nl_bdr_leads").select("id", { count: "exact", head: true }).eq("client_id", clientId),
      db.from("firm_nl_bdr_leads").select("id", { count: "exact", head: true }).eq("client_id", clientId).gte("created_at", d30),
      db.from("attribution_revenue_links").select("matched_amount, status").eq("client_id", clientId).limit(10000),
      db.from("ad_performance_records").select("client_id, campaign_id, metric_date, spend_amount, leads, source").eq("client_id", clientId).limit(50000),
    ]).then(([a, b, r, s]: any[]) => {
      const links = (r.data || []) as { matched_amount: number | null; status: string }[];
      setStats({ leads: a.count || 0, leads30: b.count || 0,
        revenue: links.filter((x) => x.status === "confirmed").reduce((t, x) => t + Number(x.matched_amount || 0), 0),
        revPending: links.filter((x) => x.status !== "confirmed" && x.status !== "rejected").reduce((t, x) => t + Number(x.matched_amount || 0), 0),
        spend: bestRows(s.data || []).reduce((t, x) => t + Number(x.spend_amount || 0), 0) });
    });
  }, [clientId]);

  const loadHistory = useCallback(async () => {
    const [ch, lg, li, em, tm] = await Promise.all([
      db.from("firm_change_log").select("changed_at, table_name, action, changed_by, row_id, before, after, internal").eq("client_id", clientId).order("changed_at", { ascending: false }).limit(limit),
      db.from("firm_login_log").select("signed_in_at, user_id").eq("client_id", clientId).order("signed_in_at", { ascending: false }).limit(Math.min(limit, 500)),
      db.from("firm_lead_intake").select("received_at, vendor, status, pipe").eq("client_id", clientId).order("received_at", { ascending: false }).limit(Math.min(limit, 500)),
      db.from("email_delivery_records").select("created_at, delivery_channel, email_subject, recipient_email, delivery_status").eq("client_id", clientId).order("created_at", { ascending: false }).limit(Math.min(limit, 500)),
      db.from("firm_team_members").select("user_id, full_name, email").eq("client_id", clientId),
    ]);
    const names: Record<string, string> = {};
    for (const p of staff) names[p.user_id] = `${p.name} (NewLight)`;
    for (const m of (tm.data || []) as any[]) if (m.user_id) names[m.user_id] = m.full_name || m.email;
    const list = timeline(ch.data || [], {
      logins: lg.data || [], intake: li.data || [], staff: new Set(staff.map((p) => p.user_id)),
      messages: ((em.data || []) as any[]).map((m) => ({ created_at: m.created_at, channel: m.delivery_channel === "sms" ? "sms" : "email", subject: m.email_subject, status: m.delivery_status })),
    }, names);
    setItems((prev) => { if (prev && list[0] && prev[0]?.at !== list[0].at) setFresh(list[0].at); return list; });
  }, [clientId, limit, staff]);

  // Live: hear new change-log rows for this client right away; poll as a safety net.
  useEffect(() => {
    loadHistory();
    const ch = supabase.channel(`client-overview-${clientId}`).on("postgres_changes" as any, { event: "INSERT", schema: "public", table: "firm_change_log", filter: `client_id=eq.${clientId}` }, () => loadHistory()).subscribe();
    const t = setInterval(() => { if (!document.hidden) loadHistory(); }, 30000);
    return () => { clearInterval(t); supabase.removeChannel(ch); };
  }, [loadHistory, clientId]);

  const shown = useMemo(() => (items || []).filter((i) => (cat === "all" || i.cat === cat) && (!q.trim() || `${i.text} ${i.who || ""}`.toLowerCase().includes(q.trim().toLowerCase()))), [items, cat, q]);
  const counts = useMemo(() => { const c: Partial<Record<Cat, number>> = {}; for (const i of items || []) c[i.cat] = (c[i.cat] || 0) + 1; return c; }, [items]);
  const sells = firm ? firmSteps(null, firm.package).includes(3) : false;
  // Dec 30 2026: the week of grace before "no logins" alerts counts from activation, not from when the account was built.
  const [liveAt, setLiveAt] = useState<string | null>(null);
  useEffect(() => { if (clientId) supabase.from("crm_deals").select("fully_activated_at").eq("provisioned_client_id", clientId).not("fully_activated_at", "is", null).order("fully_activated_at", { ascending: false }).limit(1).then(({ data }: any) => setLiveAt(data?.[0]?.fully_activated_at || null)); }, [clientId]);
  const health = firm ? firmHealth(firm, sells, new Date(), liveAt) : null;

  const csv = () => {
    const blob = new Blob([timelineCsv(shown)], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${(firm?.name || "client").replace(/[^\w -]/g, "")} history.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const openFirm = () => { try { sessionStorage.setItem("nl-firm-last", clientId); } catch { /* storage off */ } navigate("/firm"); };

  if (firm === null) return <div className="space-y-3"><Link to="/admin/clients" className="text-xs text-white/50 hover:text-white">← Client Accounts</Link><p className="text-sm text-white/60">This client account wasn't found.</p></div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/clients" className="inline-flex items-center gap-1 text-xs text-white/50 hover:text-white"><ArrowLeft className="h-3 w-3" />Client Accounts</Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-white">{firm?.name || "…"}
            {firm && (firm.is_demo ? <span className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] font-normal text-white/45">demo</span>
              : <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,.35)]"><Radio className="h-3 w-3" />Live</span>)}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <label className="flex items-center gap-1.5 text-[11px] text-white/50" title="Gets this firm's alerts, change requests and to-dos">Assigned employee
              <select value={owner.set || ""} onChange={(e) => saveOwner(e.target.value)} className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-white">
                <option value="">{owner.checkin ? `Check-in host · ${staff.find((p) => p.user_id === owner.checkin)?.name || "staff"}` : "Not set"}</option>
                {staff.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-white/50" title="The person the firm sees as its contact">Point of contact
              <select value={owner.poc || ""} onChange={(e) => savePoc(e.target.value)} className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-white">
                <option value="">Same as assigned employee</option>
                {staff.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
              </select>
            </label>
          </div>
          {health && <p className={`text-xs ${health.flag === "red" ? "text-red-300" : health.flag === "yellow" ? "text-amber-200" : "text-white/45"}`}>{health.reasons[0]?.text || "All clear"}{health.reasons.length > 1 ? ` · +${health.reasons.length - 1} more in AI Growth Advisor` : ""}</p>}
        </div>
        <div className="flex gap-2">
          <Link to="/admin/growth-advisor" className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:text-white"><Sparkles className="h-3.5 w-3.5" />AI Growth Advisor</Link>
          <button onClick={openFirm} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white" style={{ background: "linear-gradient(135deg, hsl(211,96%,56%), hsl(197,92%,52%))" }}>Open account<ArrowUpRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Tile label="Leads" value={stats.leads.toLocaleString()} sub={`${stats.leads30} in 30 days`} />
        <Tile label="Calls" value={firm ? firm.sales.dials.toLocaleString() : "—"} sub="this month" />
        <Tile label="Meetings" value={firm ? firm.sales.booked : "—"} sub={firm ? `${firm.sales.held} held` : undefined} />
        {firm?.firm_type === "recruiter" && recWins
          ? <Tile label="Hiring firms won" value={recWins.firms} sub={`${recWins.placed} candidate${recWins.placed === 1 ? "" : "s"} placed · this month`} />
          : <Tile label="Won" value={firm ? firm.sales.won : "—"} sub={firm ? `${usd0(firm.sales.won_value)} this month` : undefined} />}
        <Tile label="Revenue confirmed" value={usd0(stats.revenue)} sub={stats.revPending ? `${usd0(stats.revPending)} waiting` : "from NewLight's work"} />
        <Tile label="Ad spend" value={usd0(stats.spend)} sub={stats.spend && stats.revenue ? `${(stats.revenue / stats.spend).toFixed(1)}× back` : "all time"} />
        <Tile label="Paid NewLight" value={firm ? usd0(firm.money.paid_total) : "—"} sub={firm?.money.next ? `next ${usd0(firm.money.next.amount || 0)} ${firm.money.next.due_date.slice(5, 10).replace("-", "/")}` : undefined} />
        <Tile label="Team" value={firm ? firm.team.total : "—"} sub={firm ? `${firm.team.active} signed in` : undefined} />
      </div>

      <ClientSuccessPanel clientId={clientId} firmType={firm?.firm_type} />

      <AdSpendPanel fixedClientId={clientId} />

      <div className={box}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>Everything that happened</p>
          <span className="text-[10px] text-white/40">Live · {items ? `${items.length.toLocaleString()} events` : "loading"}</span>
          <div className="relative ml-auto min-w-[180px]">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search history" className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-1.5 pl-8 pr-2 text-xs text-white placeholder:text-white/30 outline-none" />
          </div>
          <button onClick={csv} disabled={!shown.length} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75 hover:text-white disabled:opacity-40"><Download className="h-3 w-3" />CSV</button>
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          <button onClick={() => setCat("all")} className={`rounded-full border px-2.5 py-1 text-[11px] ${cat === "all" ? "border-white/40 text-white" : "border-white/10 text-white/50"}`}>All</button>
          {(Object.keys(CAT_LABEL) as Cat[]).filter((k) => counts[k]).map((k) => (
            <button key={k} onClick={() => setCat(k)} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${cat === k ? "border-white/40 text-white" : "border-white/10 text-white/50"}`}><span className={`h-1.5 w-1.5 rounded-full ${DOT[k]}`} />{CAT_LABEL[k]} · {counts[k]}</button>
          ))}
        </div>
        {!items ? <p className="py-6 text-center text-xs text-white/40">Loading history…</p> : !shown.length ? <p className="py-6 text-center text-xs text-white/45">Nothing {q || cat !== "all" ? "matches" : "has happened in this account yet"}.</p> : (
          <ol className="max-h-[640px] space-y-0.5 overflow-y-auto pr-1">
            {shown.map((i, n) => (
              <li key={`${i.at}-${n}`} className={`flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-xs ${i.at === fresh && n === 0 ? "bg-emerald-400/10" : "hover:bg-white/[0.03]"}`}>
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${DOT[i.cat]}`} />
                <div className="min-w-0 flex-1"><p className="text-white/85">{i.text}{i.internal && <span className="ml-1.5 rounded border border-white/15 px-1 text-[9px] text-white/45" title="Only NewLight sees this; the firm's history and exam export leave it out">NewLight only</span>}</p><p className="text-[10px] text-white/40">{fmt(i.at)} · {CAT_LABEL[i.cat]}{i.who ? ` · ${i.who}` : ""}</p></div>
              </li>
            ))}
          </ol>
        )}
        {items && items.length >= limit && <button onClick={() => setLimit(limit * 5)} className="mt-2 w-full rounded-lg border border-white/10 py-1.5 text-[11px] text-white/60 hover:text-white">Load older history</button>}
      </div>
    </div>
  );
}
