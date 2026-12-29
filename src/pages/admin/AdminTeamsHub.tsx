import { positionName } from "@/lib/firmModules";
// Admin → Team & Access (Dec 26 2026, Niko: NewLight's admin sees all team stuff and tracks and stores everything).
// Two tabs: Firm teams (every firm's people, positions, status, sign-ins and full change history, CSV) and
// NewLight & platform users (the existing user manager). History comes from firm_change_log + firm_login_log
// (permanent; rules in src/lib/firmTeamEdit.ts, tested).
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, ExternalLink, History as HistoryIcon, Mail, Pause, Play, RefreshCw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import AdminTeam from "@/pages/admin/AdminTeam";
import { historyCsv, historyItems, statusWord, teamCsv, type ChangeRow, type HistoryItem, type LoginRow } from "@/lib/firmTeamEdit";
import { inviteRoleFor, memberTitle, type TeamMember } from "@/lib/firmTeam";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.72)" };
const input = "rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none";
const small = "rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75 hover:text-white disabled:opacity-40";
const download = (name: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
interface Firm { id: string; business_name: string; is_demo: boolean | null; firm_type: string }
interface Row extends TeamMember { firm: string; firmType: string; firmDemo: boolean; lastIn: string | null; teamName: string | null }

export default function AdminTeamsHub() {
  const [tab, setTab] = useState<"firms" | "newlight">("firms");
  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-xl border border-white/10 p-1" style={card} role="tablist">
        {([["firms", "Firm teams"], ["newlight", "NewLight & platform users"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${tab === k ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`}>{l}</button>
        ))}
      </div>
      {tab === "firms" ? <FirmTeams /> : <AdminTeam />}
    </div>
  );
}

function FirmTeams() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [firms, setFirms] = useState<Firm[]>([]);
  const [q, setQ] = useState("");
  const [firm, setFirm] = useState("");
  const [status, setStatus] = useState("");
  const [demos, setDemos] = useState(false);
  const [open, setOpen] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    const since = new Date(Date.now() - 180 * 86400000).toISOString();
    const [{ data: f }, { data: m }, { data: lg }, { data: t }] = await Promise.all([
      db.from("clients").select("id, business_name, is_demo, firm_type").not("firm_type", "is", null).neq("firm_type", "agency").order("business_name"),
      db.from("firm_team_members").select("*").order("created_at").limit(20000),
      db.from("firm_login_log").select("user_id, client_id, signed_in_at").gte("signed_in_at", since).order("signed_in_at", { ascending: false }).limit(20000),
      db.from("nl_sales_teams").select("id, name").not("client_id", "is", null),
    ]);
    const F = new Map(((f || []) as Firm[]).map((x) => [x.id, x]));
    const last = new Map<string, string>();
    for (const r of (lg || []) as any[]) { const k = `${r.client_id}:${r.user_id}`; if (!last.has(k)) last.set(k, r.signed_in_at); }
    const T = new Map(((t || []) as any[]).map((x) => [x.id, x.name]));
    setFirms((f || []) as Firm[]);
    setRows(((m || []) as TeamMember[]).filter((x) => F.has(x.client_id)).map((x) => ({
      ...x, firm: F.get(x.client_id)!.business_name, firmType: F.get(x.client_id)!.firm_type, firmDemo: !!F.get(x.client_id)!.is_demo,
      lastIn: x.user_id ? last.get(`${x.client_id}:${x.user_id}`) || null : null, teamName: x.team_id ? T.get(x.team_id) || null : null,
    })));
    setBusy(false);
  };
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => (rows || []).filter((r) => (demos || !r.firmDemo) && (!firm || r.client_id === firm)
    && (!status ? r.status !== "removed" : r.status === status)
    && (!q.trim() || [r.full_name, r.email, r.position, r.title, r.firm].join(" ").toLowerCase().includes(q.trim().toLowerCase()))), [rows, demos, firm, status, q]);
  const live = (rows || []).filter((r) => demos || !r.firmDemo);
  const stuck = live.filter((r) => r.status === "invited" && r.invited_at && Date.now() - new Date(r.invited_at).getTime() > 3 * 86400000 && !r.lastIn);
  const stat = (l: string, v: number, tone = "") => <div className="rounded-xl border border-white/10 px-3 py-2" style={card}><p className={`text-lg font-bold ${tone || "text-white"}`}>{v}</p><p className="text-[10px] text-white/45">{l}</p></div>;

  const openFirm = (r: Row, path = "positions") => { try { sessionStorage.setItem("nl-firm-last", r.client_id); } catch { /* storage off */ } navigate(`/firm/${path}`); };
  const setStatusFor = async (r: Row, s: "paused" | "active" | "added" | "invited") => {
    const { error } = await db.from("firm_team_members").update({ status: s, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) toast.error(error.message); else { toast.success(s === "paused" ? `${r.full_name || r.email} paused` : `${r.full_name || r.email} can sign in again`); load(); }
  };
  const resend = async (r: Row) => {
    const { data, error } = await supabase.functions.invoke("invite-user", { body: { email: r.email, role: inviteRoleFor(r.position), full_name: r.full_name || undefined, position: memberTitle(r), phone: r.phone || undefined, client_id: r.client_id } });
    if (error || data?.error) { toast.error(data?.error || error?.message || "Invite failed"); return; }
    await db.from("firm_team_members").update({ status: r.status === "active" ? "active" : "invited", invited_at: new Date().toISOString(), user_id: data?.user_id || r.user_id || null }).eq("id", r.id);
    toast.success(`Invite sent to ${r.email}`); load();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h1 className="text-xl font-bold text-white">Firm teams</h1>
          <p className="text-xs text-white/50">Everyone on every firm's team: position, status, sign-ins, and every change ever made. Kept permanently.</p></div>
        <div className="flex gap-2">
          <button onClick={load} className={small}><RefreshCw className={`mr-1 inline h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />Refresh</button>
          <button disabled={!rows} onClick={() => download("Firm teams.csv", teamCsv(shown.map((r) => ({ firm: r.firm, full_name: r.full_name, email: r.email, phone: r.phone, title: r.title, position: r.position, team: r.teamName, status: statusWord(r.status), last_sign_in: r.lastIn, invited_at: r.invited_at }))))} className={small}><Download className="mr-1 inline h-3.5 w-3.5" />CSV</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stat("People", live.filter((r) => r.status !== "removed").length)}
        {stat("Active", live.filter((r) => r.status === "active").length, "text-emerald-300")}
        {stat("Invited, not signed in 3+ days", stuck.length, stuck.length ? "text-amber-200" : "")}
        {stat("Not invited yet", live.filter((r) => r.status === "added").length)}
        {stat("Paused", live.filter((r) => r.status === "paused").length, "text-sky-200")}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
          <input className={`${input} w-full pl-8`} placeholder="Search name, email, position or firm" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className={input} value={firm} onChange={(e) => setFirm(e.target.value)} aria-label="Firm"><option value="">Every firm</option>{firms.filter((f) => demos || !f.is_demo).map((f) => <option key={f.id} value={f.id}>{f.business_name}</option>)}</select>
        <select className={input} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Current team</option>{["active", "invited", "added", "paused", "removed"].map((s) => <option key={s} value={s}>{statusWord(s)}</option>)}</select>
        <label className="flex items-center gap-1.5 text-xs text-white/60"><input type="checkbox" checked={demos} onChange={(e) => setDemos(e.target.checked)} />Show demos</label>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-white/10" style={card}>
        {!rows ? <p className="p-6 text-center text-sm text-white/40">Loading…</p> : shown.length === 0 ? <p className="p-6 text-center text-sm text-white/45">{live.length ? "No one matches." : "No firm has team members yet. Turn on Show demos to see the demo firms."}</p> : (
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-white/40"><tr>
              <th className="px-3 py-2 font-medium">Person</th><th className="px-3 py-2 font-medium">Firm</th><th className="px-3 py-2 font-medium">Position</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Last sign-in</th><th className="px-3 py-2" />
            </tr></thead>
            <tbody className="divide-y divide-white/5">
              {shown.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="px-3 py-2"><p className="text-white">{r.full_name || r.email}</p><p className="text-[10px] text-white/45">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p></td>
                  <td className="px-3 py-2 text-white/70">{r.firm}{r.firmDemo && <span className="ml-1 text-[9px] text-white/35">demo</span>}</td>
                  <td className="px-3 py-2 text-white/70">{positionName(r.position, r.firmType)}{r.title ? <span className="block text-[10px] text-white/40">{r.title}</span> : null}{r.teamName ? <span className="block text-[10px] text-sky-200/70">{r.teamName}</span> : null}</td>
                  <td className="px-3 py-2 text-white/70">{statusWord(r.status)}</td>
                  <td className="px-3 py-2 text-white/55">{r.lastIn ? new Date(r.lastIn).toLocaleDateString() : "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button onClick={() => setOpen(r)} className={small}><HistoryIcon className="mr-1 inline h-3.5 w-3.5" />History</button>
                    <button onClick={() => openFirm(r)} className={`${small} ml-1`} title="Open this firm's Team & Access"><ExternalLink className="h-3.5 w-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && <PersonDrawer r={open} onClose={() => setOpen(null)} onOpenFirm={() => openFirm(open)} onPause={() => setStatusFor(open, "paused")} onResume={() => setStatusFor(open, open.lastIn ? "active" : open.invited_at ? "invited" as any : "added")} onResend={() => resend(open)} />}
    </div>
  );
}

function PersonDrawer({ r, onClose, onOpenFirm, onPause, onResume, onResend }: { r: Row; onClose: () => void; onOpenFirm: () => void; onPause: () => void; onResume: () => void; onResend: () => void }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  useEffect(() => {
    (async () => {
      const [{ data: ch }, { data: lg }, { data: team }] = await Promise.all([
        db.from("firm_change_log").select("changed_at, table_name, action, changed_by, row_id, before, after").eq("client_id", r.client_id).eq("table_name", "firm_team_members").eq("row_id", r.id).order("changed_at", { ascending: false }).limit(1000),
        r.user_id ? db.from("firm_login_log").select("signed_in_at, user_id, aal").eq("client_id", r.client_id).eq("user_id", r.user_id).order("signed_in_at", { ascending: false }).limit(500) : { data: [] },
        db.from("firm_team_members").select("user_id, full_name, email").eq("client_id", r.client_id).not("user_id", "is", null),
      ]);
      const names = Object.fromEntries(((team || []) as any[]).map((t) => [t.user_id, t.full_name || t.email]));
      setItems(historyItems((ch || []) as ChangeRow[], (lg || []) as LoginRow[], names, { memberId: r.id, userId: r.user_id }));
    })();
  }, [r]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 p-5" style={{ background: "hsl(218 38% 10%)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div><p className="text-base font-semibold text-white">{r.full_name || r.email}</p><p className="text-xs text-white/50">{positionName(r.position, r.firmType)} · {r.firm}</p><p className="text-[11px] text-white/40">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p></div>
          <button onClick={onClose} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button onClick={onOpenFirm} className={small}><ExternalLink className="mr-1 inline h-3.5 w-3.5" />Edit in their Team & Access</button>
          {(r.status === "added" || r.status === "invited") && <button onClick={onResend} className={small}><Mail className="mr-1 inline h-3.5 w-3.5" />{r.status === "added" ? "Send invite" : "Resend invite"}</button>}
          {r.status === "paused" ? <button onClick={onResume} className={small}><Play className="mr-1 inline h-3.5 w-3.5" />Resume</button>
            : r.status !== "removed" && r.status !== "added" && !/owner/i.test(r.position) && <button onClick={onPause} className={small}><Pause className="mr-1 inline h-3.5 w-3.5" />Pause</button>}
          <button disabled={!items} onClick={() => download(`${r.full_name || r.email} history.csv`, historyCsv(items || []))} className={small}><Download className="mr-1 inline h-3.5 w-3.5" />CSV</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          {[["Status", statusWord(r.status)], ["Last sign-in", r.lastIn ? new Date(r.lastIn).toLocaleString() : "—"], ["Invited", r.invited_at ? new Date(r.invited_at).toLocaleDateString() : "—"],
            ["Pages", (r.extra_modules || []).length || (r.removed_modules || []).length ? `+${(r.extra_modules || []).length} / −${(r.removed_modules || []).length} vs position` : "Same as position"]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-white/[0.04] px-2.5 py-2"><p className="text-white/40">{k}</p><p className="text-white/85">{v}</p></div>
          ))}
        </div>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">History</p>
        {!items ? <p className="mt-2 text-xs text-white/40">Loading…</p> : items.length === 0 ? <p className="mt-2 text-xs text-white/40">No changes recorded yet.</p> : (
          <ul className="mt-2 space-y-2">
            {items.map((i, n) => <li key={n} className="text-[12px]"><p className="text-white/80">{i.text}</p><p className="text-[10px] text-white/40">{new Date(i.at).toLocaleString()}{i.kind !== "login" && i.who ? ` · by ${i.who}` : ""}</p></li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
