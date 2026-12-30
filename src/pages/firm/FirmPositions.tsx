import { cleanCalendarLink } from "@/lib/calendarLinkHelp";
import { CalendarLinkHelp } from "@/components/calendar/CalendarLinkHelp";
// Team & Access (Dec 15 2026; rebuilt Dec 26 2026, Niko: firms customise and edit access and team layouts, and every
// change is kept · migration 0103). Four tabs: People (add, invite, title, position, team, pause, extra pages, hand off,
// remove, hand over ownership), Positions & pages (the firm's own positions: pages, home page, pinned order, own-leads,
// manages-team), Teams (sub-teams with a manager) and History (every team and access change, and sign-ins, as CSV).
// Access is decided in src/lib/firmModules.ts; editor rules in src/lib/firmTeamEdit.ts (tested).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Eye, Mail, MoreHorizontal, Pause, Pin, Play, Plus, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { ALL_ACCESS, customPerson, customPositions, hiddenPositions, firmPositions, isSalesperson, positionAccess, setCustomAccess, type CustomPosition, positionName } from "@/lib/firmModules";
import { setViewAs, useViewAs } from "@/lib/firmViewAs";
import { inviteRoleFor, memberTitle, rosterNotAdded, useFirmSession, validEmail, type RosterPerson, type TeamMember } from "@/lib/firmTeam";
import { repWords } from "@/lib/firmWorkspace";
import { calendarForInvitee } from "@/lib/firmGoLive";
import { editorGroups, historyCsv, historyItems, isBuiltin, isOwnerPosition, lockedManager, lockedOwnLeads, positionNameProblem, positionRow, statusWord, teamCsv, toggle, type ChangeRow, type HistoryItem, type LoginRow } from "@/lib/firmTeamEdit";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.72)" };
const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]/50 focus:outline-none";
const small = "rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75 hover:text-white hover:bg-white/[0.04] disabled:opacity-40";
const primary = "rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50";
const primaryBg = { background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" };
const STATUS: Record<TeamMember["status"], { l: string; c: string }> = {
  added: { l: "Not invited", c: "text-white/55 border-white/15" },
  invited: { l: "Invited", c: "text-amber-200 border-amber-400/30" },
  active: { l: "Active", c: "text-emerald-300 border-emerald-400/30" },
  paused: { l: "Paused", c: "text-sky-200 border-sky-400/30" },
  removed: { l: "Removed", c: "text-white/30 border-white/10" },
};
type Tab = "people" | "positions" | "teams" | "history";
interface Team { id: string; name: string; manager_user_id: string | null }
const download = (name: string, text: string) => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
};
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—");

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-white/10 p-5" style={{ background: "hsl(218 38% 11%)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold text-white">{title}</p>
          <button onClick={onClose} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

export default function FirmPositions() {
  const scope = getAccountScope()!;
  const { isAdmin, user } = useWorkspace();
  const { canManageTeam } = useFirmSession();
  const viewAs = useViewAs();
  const rw = repWords(scope.firmType);
  const [tab, setTab] = useState<Tab>("people");
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [roster, setRoster] = useState<RosterPerson[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [lastIn, setLastIn] = useState<Record<string, string>>({});
  const [ver, setVer] = useState(0); // custom positions changed

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 180 * 86400000).toISOString();
    const [{ data: m }, { data: d }, { data: t }, { data: pos }, { data: lg }] = await Promise.all([
      db.from("firm_team_members").select("*").neq("status", "removed").order("created_at"),
      db.from("activation_drafts").select("form_data").eq("draft_name", "firm-form-4").maybeSingle(),
      db.from("nl_sales_teams").select("id, name, manager_user_id").eq("client_id", scope.clientId).order("name"),
      db.from("firm_positions").select("*").order("sort"),
      db.from("firm_login_log").select("user_id, signed_in_at").gte("signed_in_at", since).order("signed_in_at", { ascending: false }).limit(5000),
    ]);
    setMembers((m || []) as TeamMember[]);
    setRoster(((d?.form_data?.firm4?.team || []) as RosterPerson[]).filter((p) => p.name || p.email));
    setTeams((t || []) as Team[]);
    const last: Record<string, string> = {};
    for (const r of (lg || []) as any[]) if (!last[r.user_id]) last[r.user_id] = r.signed_in_at;
    setLastIn(last);
    if (pos) { setCustomAccess(pos as CustomPosition[], customPerson()); setVer((v) => v + 1); }
  }, [scope.clientId]);
  useEffect(() => { load(); }, [load]);

  const positions = useMemo(() => firmPositions(scope.firmType), [scope.firmType, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => Object.fromEntries((members || []).filter((m) => m.user_id).map((m) => [m.user_id as string, m.full_name || m.email])), [members]);

  const TABS: { k: Tab; l: string; show: boolean }[] = [
    { k: "people", l: "People", show: true },
    { k: "positions", l: "Positions & pages", show: true },
    { k: "teams", l: "Teams", show: true },
    // Dec 30 2026 (Niko): no History tab in firm accounts (NewLight keeps it on Admin → Team & Access → Firm teams).
    { k: "history", l: "History", show: false },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Team & Access</h1>
          <p className="text-xs text-white/50">Who's on the team, what each position opens, how their app is laid out, and every change.</p>
        </div>
        {!canManageTeam && <p className="text-[11px] text-white/45">Ask your firm's owner or operations lead to change anything here.</p>}
      </div>
      <div className="flex gap-1 rounded-xl border border-white/10 p-1" style={card} role="tablist">
        {TABS.filter((t) => t.show).map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${tab === t.k ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
        ))}
      </div>
      {members === null ? <p className="py-10 text-center text-sm text-white/40">Loading…</p> : <>
        {tab === "people" && <People members={members} roster={roster} positions={positions} teams={teams} lastIn={lastIn} canManage={canManageTeam} isAdmin={isAdmin} userId={user?.id || null} reload={load} rw={rw} />}
        {tab === "positions" && <Positions members={members} positions={positions} canManage={canManageTeam} isAdmin={isAdmin} viewAs={viewAs} reload={load} />}
        {tab === "teams" && <Teams members={members} teams={teams} canManage={canManageTeam} reload={load} />}
        {tab === "history" && canManageTeam && <History members={members} names={names} />}
      </>}
    </div>
  );
}

// ── People ──
function People({ members, roster, positions, teams, lastIn, canManage, isAdmin, userId, reload, rw }: {
  members: TeamMember[]; roster: RosterPerson[]; positions: string[]; teams: Team[]; lastIn: Record<string, string>;
  canManage: boolean; isAdmin: boolean; userId: string | null; reload: () => void; rw: ReturnType<typeof repWords>;
}) {
  const scope = getAccountScope()!;
  const { userRole } = useWorkspace();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | TeamMember["status"]>("all");
  const [adding, setAdding] = useState<(RosterPerson & { title?: string; sells?: boolean }) | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [dlg, setDlg] = useState<{ kind: "remove" | "pause" | "pages" | "handoff" | "owner"; m: TeamMember } | null>(null);
  const fromForm4 = useMemo(() => rosterNotAdded(roster, members), [roster, members]);
  const shown = members.filter((m) => (status === "all" || m.status === status)
    && (!q.trim() || [m.full_name, m.email, m.title, m.position].join(" ").toLowerCase().includes(q.trim().toLowerCase())));
  const canOwn = isAdmin || userRole === "client_owner";
  const teamName = (id?: string | null) => teams.find((t) => t.id === id)?.name || null;

  const up = async (m: TeamMember, v: Record<string, unknown>, done: string) => {
    const { error } = await db.from("firm_team_members").update({ ...v, updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) { toast.error(/status_check|team_id|extra_modules/.test(error.message) ? "This needs the latest database update. Try again in a minute." : error.message); return false; }
    toast.success(done); reload(); return true;
  };
  const save = async (p: RosterPerson & { title?: string; sells?: boolean; calendar?: string }) => {
    const email = (p.email || "").trim();
    if (!validEmail(email)) { toast.error("Enter a valid email"); return; }
    if ((p.calendar || "").trim() && !cleanCalendarLink(p.calendar)) { toast.error("The calendar link must start with https:// or webcal://"); return; }
    if (!p.role) { toast.error("Pick a position"); return; }
    setBusy("add");
    const { error } = await db.from("firm_team_members").insert({ full_name: (p.name || "").trim() || null, email, phone: (p.phone || "").trim() || null, position: p.role, license: p.license || null, states: p.states || null,
      title: (p.title || "").trim() || null, sells: !isSalesperson(p.role) && !!p.sells, calendar_ics_url: cleanCalendarLink(p.calendar) });
    setBusy(null);
    if (error) { toast.error(/duplicate|unique/i.test(error.message) ? "That email is already on the team" : error.message); return; }
    toast.success(`${p.name || email} added as ${p.role}`); setAdding(null); reload();
  };
  const invite = async (m: TeamMember) => {
    setBusy(m.id);
    const { data, error } = await supabase.functions.invoke("invite-user", {
      body: { email: m.email, role: inviteRoleFor(m.position), full_name: m.full_name || undefined, position: memberTitle(m), phone: m.phone || undefined, client_id: scope.clientId },
    });
    if (error || data?.error) { setBusy(null); toast.error(data?.error || error?.message || "Invite failed"); return; }
    await db.from("firm_team_members").update({ status: m.status === "active" ? "active" : "invited", invited_at: new Date().toISOString(), invited_by: userId,
      user_id: data?.user_id || m.user_id || null, updated_at: new Date().toISOString() }).eq("id", m.id);
    await calendarForInvitee(m.position, (data as any)?.user_id || m.user_id, m.full_name || m.email, !!m.sells);
    setBusy(null);
    const text = data?.sms_status === "sent" ? " and texted" : data?.sms_status && data.sms_status !== "sent" ? ` (text: ${data.sms_status})` : "";
    toast.success(data?.invite_email_sent === false ? `Account ready, but the email didn't send${text}. Use Resend.` : `Invite emailed to ${m.email}${text}`);
    reload();
  };
  const exportCsv = () => download(`${scope.name} team.csv`, teamCsv(members.map((m) => ({ full_name: m.full_name, email: m.email, phone: m.phone, title: m.title, position: m.position,
    team: teamName(m.team_id), status: statusWord(m.status), last_sign_in: m.user_id ? lastIn[m.user_id] || "" : "", invited_at: m.invited_at || "" }))));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
          <input className={`${input} pl-8`} placeholder="Search name, email, title or position" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className={`${input} w-auto`} value={status} onChange={(e) => setStatus(e.target.value as any)} aria-label="Filter by status">
          <option value="all">Everyone ({members.length})</option>
          {(["active", "invited", "added", "paused"] as const).map((s) => <option key={s} value={s}>{STATUS[s].l} ({members.filter((m) => m.status === s).length})</option>)}
        </select>
        {canManage && <button onClick={exportCsv} className={small}><Download className="mr-1 inline h-3.5 w-3.5" />CSV</button>}
        {canManage && <button onClick={() => setAdding({ name: "", email: "", role: "", license: "", states: "" })} className={primary} style={primaryBg}><UserPlus className="mr-1 inline h-3.5 w-3.5" />Add person</button>}
      </div>

      {adding && (
        <div className="rounded-2xl border border-[hsl(211,96%,60%)]/30 p-4" style={card}>
          <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold text-white">Add a person</p>
            <button onClick={() => setAdding(null)} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={input} placeholder="Full name" value={adding.name || ""} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
            <input className={input} placeholder="Email" type="email" value={adding.email || ""} onChange={(e) => setAdding({ ...adding, email: e.target.value })} />
            <input className={input} placeholder="Mobile (for the invite text and sign-in codes)" type="tel" value={adding.phone || ""} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} />
            <select className={input} value={adding.role || ""} onChange={(e) => setAdding({ ...adding, role: e.target.value })}>
              <option value="">Position…</option>
              {positions.map((p) => <option key={p} value={p}>{positionName(p, scope.firmType)}</option>)}
            </select>
            <input className={input} placeholder="Job title they use, e.g. Wealth advisor (optional)" value={adding.title || ""} onChange={(e) => setAdding({ ...adding, title: e.target.value })} />
            <input className={input} placeholder={scope.firmType === "insurance" ? "License number (optional)" : scope.firmType === "recruiter" ? "Licenses or certifications (optional)" : "CRD / licenses (optional)"} value={adding.license || ""} onChange={(e) => setAdding({ ...adding, license: e.target.value })} />
            <input className={input} placeholder="Licensed states, e.g. CA, TX (optional)" value={adding.states || ""} onChange={(e) => setAdding({ ...adding, states: e.target.value })} />
            <div className="sm:col-span-2">
              <input className={input} placeholder="Their calendar link (Google / Outlook / iCloud, optional)" value={(adding as any).calendar || ""} onChange={(e) => setAdding({ ...adding, calendar: e.target.value } as any)} />
              <p className="mt-1 text-[11px] text-white/40">Their busy times will block their booking links as soon as they sign in. They can change it later in My calendar.</p>
              <CalendarLinkHelp className="mt-1" />
            </div>
          </div>
          {adding.role && <p className="mt-3 text-xs text-white/50">{adding.role}: {positionAccess(adding.role).why}{isSalesperson(adding.role) ? ` Shows as a ${rw.oneLower} on the sales board and works only their own leads.` : ""}</p>}
          {adding.role && !isSalesperson(adding.role) && (
            <label className="mt-2 flex items-center gap-2 text-xs text-white/70">
              <input type="checkbox" checked={!!adding.sells} onChange={(e) => setAdding({ ...adding, sells: e.target.checked })} />
              Also works their own leads (dialer, leads, calendar, sales board). Keeps everything else they see.
            </label>
          )}
          <div className="mt-4 flex gap-2">
            <button disabled={busy === "add"} onClick={() => save(adding)} className={primary} style={primaryBg}>Add to team</button>
            <button onClick={() => setAdding(null)} className={small}>Cancel</button>
          </div>
          <p className="mt-2 text-[11px] text-white/40">Adding doesn't email anyone. Send the invite from the list when you're ready.</p>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/10" style={card}>
        {shown.length === 0 ? <p className="p-6 text-center text-sm text-white/45">{members.length ? "No one matches." : "No one on the team yet."}</p> : (
          <div className="divide-y divide-white/5">
            {shown.map((m) => {
              const who = m.full_name || m.email;
              const extras = (m.extra_modules || []).length + (m.removed_modules || []).length;
              return (
                <div key={m.id} className={`grid items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] ${m.status === "paused" ? "opacity-70" : ""}`}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{who}{m.title ? <span className="ml-2 text-xs font-normal text-white/55">{m.title}</span> : null}</p>
                    <p className="truncate text-[11px] text-white/45">{[m.email, m.phone].filter(Boolean).join(" · ")}</p>
                    <p className="text-[10px] text-white/35">{m.user_id && lastIn[m.user_id] ? `Last sign-in ${when(lastIn[m.user_id])}` : m.status === "invited" ? `Invited ${when(m.invited_at)} · not signed in yet` : m.status === "added" ? "Not invited yet" : "No sign-ins in 6 months"}
                      {extras ? <span className="ml-1.5 text-amber-200/80">· custom pages</span> : null}</p>
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    {canManage && !isOwnerPosition(m.position) ? (
                      <select aria-label={`Position for ${who}`} value={m.position} onChange={(e) => up(m, { position: e.target.value }, `${who} is now ${positionName(e.target.value, scope.firmType)}`)} className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white/85">
                        {!positions.includes(m.position) && <option value={m.position}>{positionName(m.position, scope.firmType)}</option>}
                        {positions.filter((p) => !isOwnerPosition(p) || isOwnerPosition(m.position)).map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    ) : <span className="inline-block rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/75">{positionName(m.position, scope.firmType)}</span>}
                    {canManage && <input aria-label={`Job title for ${who}`} defaultValue={m.title || ""} placeholder="Job title (optional)"
                      onBlur={(e) => { const v = e.target.value.trim(); if (v !== (m.title || "")) up(m, { title: v || null }, v ? `Title set to ${v}` : "Title cleared"); }}
                      className="w-full rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-white/80 placeholder:text-white/30" />}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    {canManage && teams.length > 0 ? (
                      <select aria-label={`Team for ${who}`} value={m.team_id || ""} onChange={(e) => up(m, { team_id: e.target.value || null }, e.target.value ? `${who} joined ${teamName(e.target.value)}` : `${who} left the team`)} className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white/80">
                        <option value="">No team</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    ) : teamName(m.team_id) ? <span className="text-[11px] text-white/60">{teamName(m.team_id)}</span> : null}
                    {isSalesperson(m.position) ? <p className="text-[10px] text-white/40">Own leads only</p> : canManage ? (
                      <label className="flex items-center gap-1.5 text-[11px] text-white/60"><input type="checkbox" checked={!!m.sells} onChange={(e) => up(m, { sells: e.target.checked }, e.target.checked ? `${who} now works their own leads too` : "Sales tools removed")} />Also works own leads</label>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[m.status].c}`}>{STATUS[m.status].l}</span>
                    {canManage && (m.status === "added" || m.status === "invited") && (
                      <button disabled={busy === m.id} onClick={() => invite(m)} className={small}><Mail className="mr-1 inline h-3.5 w-3.5" />{m.status === "added" ? "Invite" : "Resend"}</button>
                    )}
                    {canManage && (
                      <div className="relative">
                        <button onClick={() => setMenu(menu === m.id ? null : m.id)} aria-label={`More for ${who}`} className="rounded-lg p-1.5 text-white/50 hover:bg-white/5 hover:text-white"><MoreHorizontal className="h-4 w-4" /></button>
                        {menu === m.id && (
                          <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-white/10 py-1 text-xs shadow-2xl" style={{ background: "hsl(218 38% 13%)" }} onMouseLeave={() => setMenu(null)}>
                            <MenuItem onClick={() => { setMenu(null); setDlg({ kind: "pages", m }); }}>Extra or fewer pages…</MenuItem>
                            {m.status === "paused"
                              ? <MenuItem onClick={() => { setMenu(null); up(m, { status: m.user_id && lastIn[m.user_id] ? "active" : m.invited_at ? "invited" : "added", paused_by: null }, `${who} can sign in again`); }}><Play className="mr-1.5 inline h-3 w-3" />Resume access</MenuItem>
                              : m.status !== "added" && !isOwnerPosition(m.position) && <MenuItem onClick={() => { setMenu(null); setDlg({ kind: "pause", m }); }}><Pause className="mr-1.5 inline h-3 w-3" />Pause access (leave, holiday)…</MenuItem>}
                            {m.user_id && <MenuItem onClick={() => { setMenu(null); setDlg({ kind: "handoff", m }); }}>Hand their work to someone…</MenuItem>}
                            {canOwn && !isOwnerPosition(m.position) && m.user_id && m.status !== "paused" && <MenuItem onClick={() => { setMenu(null); setDlg({ kind: "owner", m }); }}>Make them the owner…</MenuItem>}
                            {!isOwnerPosition(m.position) && <MenuItem danger onClick={() => { setMenu(null); setDlg({ kind: "remove", m }); }}><Trash2 className="mr-1.5 inline h-3 w-3" />{m.status === "invited" ? "Cancel invite and remove…" : "Remove from team…"}</MenuItem>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {canManage && fromForm4.length > 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 p-4" style={card}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">From your Activation Meeting · not on the team yet</p>
          {fromForm4.map((p) => (
            <div key={p.email} className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm text-white/80">{p.name || p.email} <span className="text-xs text-white/40">· {p.role || "no position"}</span></p>
              <button onClick={() => setAdding({ ...p, role: p.role && positions.includes(p.role) ? p.role : "" })} className={small}>Add</button>
            </div>
          ))}
        </div>
      )}

      {dlg?.kind === "pages" && <PagesDialog m={dlg.m} onClose={() => setDlg(null)} onSave={async (extra, removed) => { if (await up(dlg.m, { extra_modules: extra, removed_modules: removed }, "Pages saved")) setDlg(null); }} />}
      {(dlg?.kind === "remove" || dlg?.kind === "pause" || dlg?.kind === "handoff") && (
        <LeaveDialog kind={dlg.kind} m={dlg.m} members={members} onClose={() => setDlg(null)} onDone={async (backup) => {
          const m = dlg.m;
          if (backup) {
            const { data, error } = await db.rpc("firm_member_handoff", { p_member_id: m.id, p_to_user: backup });
            if (error) { toast.error(error.message); return; }
            toast.success(`Handed over ${data?.leads ?? 0} leads and ${data?.tasks ?? 0} client tasks`);
          }
          if (dlg.kind === "remove") await up(m, { status: "removed" }, `${m.full_name || m.email} removed; their history is kept`);
          else if (dlg.kind === "pause") await up(m, { status: "paused", paused_by: userId }, `${m.full_name || m.email} is paused; nothing is deleted`);
          else reload();
          setDlg(null);
        }} />
      )}
      {dlg?.kind === "owner" && <OwnerDialog m={dlg.m} positions={positions} onClose={() => setDlg(null)} onDone={async (oldPos) => {
        const { error } = await db.rpc("firm_transfer_owner", { p_client_id: scope.clientId, p_to_member: dlg.m.id, p_old_owner_position: oldPos });
        if (error) { toast.error(error.message); return; }
        toast.success(`${dlg.m.full_name || dlg.m.email} is now the owner`); setDlg(null); reload();
      }} />}
    </div>
  );
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return <button onClick={onClick} className={`block w-full px-3 py-2 text-left hover:bg-white/[0.06] ${danger ? "text-red-300" : "text-white/80"}`}>{children}</button>;
}

function PagesDialog({ m, onClose, onSave }: { m: TeamMember; onClose: () => void; onSave: (extra: string[], removed: string[]) => void }) {
  const scope = getAccountScope()!;
  const groups = editorGroups(scope.firmType, scope.steps);
  const base = positionAccess(m.position).access;
  const inBase = (k: string) => base === ALL_ACCESS || (base as string[]).includes(k);
  const [extra, setExtra] = useState<string[]>(m.extra_modules || []);
  const [removed, setRemoved] = useState<string[]>(m.removed_modules || []);
  const has = (k: string) => (inBase(k) && !removed.includes(k)) || extra.includes(k);
  const flip = (k: string, on: boolean) => {
    if (inBase(k)) setRemoved(toggle(removed, k, !on)); else setExtra(toggle(extra, k, on));
  };
  return (
    <Modal title={`Pages for ${m.full_name || m.email}`} onClose={onClose}>
      <p className="mb-3 text-[11px] text-white/50">Starts from their position ({positionName(m.position, scope.firmType)}). Ticks here apply to this person only. <span className="text-amber-200/80">Amber</span> = different from the position.</p>
      <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
        {groups.map((g) => (
          <div key={g.label}><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/40">{g.label}</p>
            <div className="grid grid-cols-2 gap-1">
              {g.modules.map((mod) => {
                const on = has(mod.key); const diff = on !== inBase(mod.key);
                return <label key={mod.key} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[12px] ${diff ? "text-amber-200" : "text-white/75"}`}>
                  <input type="checkbox" checked={on} onChange={(e) => flip(mod.key, e.target.checked)} />{mod.title}</label>;
              })}
            </div></div>
        ))}
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <button onClick={() => { setExtra([]); setRemoved([]); }} className={small}>Back to the position's pages</button>
        <button onClick={() => onSave(extra, removed)} className={primary} style={primaryBg}>Save</button>
      </div>
    </Modal>
  );
}

function LeaveDialog({ kind, m, members, onClose, onDone }: { kind: "remove" | "pause" | "handoff"; m: TeamMember; members: TeamMember[]; onClose: () => void; onDone: (backup: string | null) => void }) {
  const others = members.filter((x) => x.id !== m.id && x.user_id && (x.status === "active" || x.status === "invited"));
  const [backup, setBackup] = useState<string>(kind === "handoff" ? others[0]?.user_id || "" : "");
  const [busy, setBusy] = useState(false);
  const who = m.full_name || m.email;
  const title = kind === "remove" ? `Remove ${who}?` : kind === "pause" ? `Pause ${who}?` : `Hand ${who}'s work to someone`;
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-xs text-white/60">{kind === "remove" ? `Their login to ${getAccountScope()!.name} ends now. Their calls, meetings, notes and records stay, with their name on them.`
        : kind === "pause" ? "They can't sign in until you resume them. Nothing is deleted; their leads stay theirs unless you hand them over."
        : "Their open leads and open client tasks move to the person you pick. Past calls, meetings and notes keep their name."}</p>
      {m.user_id && (
        <label className="mt-3 block text-[11px] text-white/55">Give their open leads and client tasks to
          <select className={`${input} mt-1`} value={backup} onChange={(e) => setBackup(e.target.value)}>
            {kind !== "handoff" && <option value="">Keep them where they are</option>}
            {others.map((x) => <option key={x.user_id!} value={x.user_id!}>{x.full_name || x.email} · {positionName(x.position, getAccountScope()!.firmType)}</option>)}
          </select></label>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className={small}>Cancel</button>
        <button disabled={busy || (kind === "handoff" && !backup)} onClick={async () => { setBusy(true); await onDone(backup || null); setBusy(false); }}
          className={`${primary} ${kind === "remove" ? "bg-red-600/80" : ""}`} style={kind === "remove" ? undefined : primaryBg}>
          {kind === "remove" ? "Remove" : kind === "pause" ? "Pause access" : "Hand over"}</button>
      </div>
    </Modal>
  );
}

function OwnerDialog({ m, positions, onClose, onDone }: { m: TeamMember; positions: string[]; onClose: () => void; onDone: (oldPos: string) => void }) {
  const choices = positions.filter((p) => !isOwnerPosition(p));
  const [pos, setPos] = useState(choices.find((p) => /lead \/ senior|operations/i.test(p)) || choices[0] || "");
  return (
    <Modal title={`Make ${m.full_name || m.email} the owner?`} onClose={onClose}>
      <p className="text-xs text-white/60">They get full access and can manage the team and billing questions. The current owner moves to the position you pick and keeps their login.</p>
      <label className="mt-3 block text-[11px] text-white/55">Current owner's new position
        <select className={`${input} mt-1`} value={pos} onChange={(e) => setPos(e.target.value)}>{choices.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
      <div className="mt-4 flex justify-end gap-2"><button onClick={onClose} className={small}>Cancel</button>
        <button disabled={!pos} onClick={() => onDone(pos)} className={primary} style={primaryBg}>Hand over ownership</button></div>
    </Modal>
  );
}

// ── Positions & pages ──
function Positions({ members, positions, canManage, isAdmin, viewAs, reload }: { members: TeamMember[]; positions: string[]; canManage: boolean; isAdmin: boolean; viewAs: string | null; reload: () => void }) {
  const scope = getAccountScope()!;
  const groups = useMemo(() => editorGroups(scope.firmType, scope.steps), [scope.firmType, scope.steps]);
  const allKeys = useMemo(() => groups.flatMap((g) => g.modules.map((m) => m.key)), [groups]);
  const titleOf = (k: string) => groups.flatMap((g) => g.modules).find((m) => m.key === k)?.title || k;
  const [sel, setSel] = useState(positions[0]);
  const [draft, setDraft] = useState(() => positionRow(positions[0], customPositions(), allKeys));
  const [name, setName] = useState(positions[0]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newPos, setNewPos] = useState<{ name: string; from: string } | null>(null);
  useEffect(() => { if (!positions.includes(sel)) setSel(positions[0]); }, [positions, sel]);
  useEffect(() => { setDraft(positionRow(sel, customPositions(), allKeys)); setName(sel); setDirty(false); }, [sel, allKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  const owner = isOwnerPosition(sel);
  const people = (p: string) => members.filter((m) => m.position.trim().toLowerCase() === p.trim().toLowerCase()).length;
  const edit = (v: Partial<typeof draft>) => { setDraft({ ...draft, ...v }); setDirty(true); };
  const reachable = (draft.modules || []).filter((k) => (allKeys as string[]).includes(k));

  const saveRow = async (row: Partial<CustomPosition> & { name: string }, existingId?: string) => {
    const body = { client_id: scope.clientId, name: row.name.trim(), based_on: row.based_on ?? null, modules: row.modules ?? null, home: row.home || null, nav_order: row.nav_order || [],
      own_leads_only: !!row.own_leads_only, manages_team: !!row.manages_team, sells: !!row.sells, archived: !!row.archived, updated_at: new Date().toISOString() };
    return existingId ? db.from("firm_positions").update(body).eq("id", existingId) : db.from("firm_positions").insert(body);
  };
  const save = async () => {
    const problem = positionNameProblem(name, positions, sel);
    if (problem) { toast.error(problem); return; }
    setBusy(true);
    const renamed = name.trim() !== sel;
    const existing = customPositions().find((p) => p.name.trim().toLowerCase() === sel.trim().toLowerCase());
    const row = { ...draft, name: name.trim(), based_on: draft.based_on || sel };
    let error: any = null;
    if (renamed && !existing) {
      // A built-in renamed: the firm's own copy under the new name, the built-in hidden.
      ({ error } = await saveRow(row));
      const old = hiddenPositions().find((p) => p.name.trim().toLowerCase() === sel.trim().toLowerCase());
      if (!error) ({ error } = await saveRow({ name: sel, archived: true }, old?.id));
    } else ({ error } = await saveRow(row, existing?.id));
    if (!error && renamed) ({ error } = await db.from("firm_team_members").update({ position: name.trim(), updated_at: new Date().toISOString() }).eq("client_id", scope.clientId).ilike("position", sel));
    setBusy(false);
    if (error) { toast.error(/firm_positions/.test(error.message) ? "This needs the latest database update. Try again in a minute." : error.message); return; }
    toast.success(renamed ? `Renamed to ${name.trim()}; ${people(sel)} people moved` : `${name.trim()} saved`);
    setDirty(false); await reload(); setSel(name.trim());
  };
  const resetToBuiltin = async () => {
    const existing = customPositions().find((p) => p.name.trim().toLowerCase() === sel.trim().toLowerCase());
    if (existing?.id) await db.from("firm_positions").delete().eq("id", existing.id);
    toast.success("Back to the standard pages"); await reload(); setDraft(positionRow(sel, customPositions(), allKeys)); setDirty(false);
  };
  const hide = async () => {
    if (people(sel)) { toast.error("Move the people in this position first"); return; }
    const existing = [...customPositions(), ...hiddenPositions()].find((p) => p.name.trim().toLowerCase() === sel.trim().toLowerCase());
    const { error } = isBuiltin(scope.firmType, sel) || !existing ? await saveRow({ name: sel, archived: true }, existing?.id) : await db.from("firm_positions").delete().eq("id", existing.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`${sel} removed from the list`); await reload();
  };
  const create = async () => {
    if (!newPos) return;
    const problem = positionNameProblem(newPos.name, positions);
    if (problem) { toast.error(problem); return; }
    const from = positionRow(newPos.from, customPositions(), allKeys);
    const { error } = await saveRow({ ...from, id: undefined, name: newPos.name.trim(), based_on: from.based_on || newPos.from, own_leads_only: from.own_leads_only, manages_team: !lockedManager(newPos.from) && from.manages_team, archived: false } as any);
    if (error) { toast.error(/firm_positions/.test(error.message) ? "This needs the latest database update. Try again in a minute." : error.message); return; }
    toast.success(`${newPos.name.trim()} added, copied from ${newPos.from}`); setNewPos(null); await reload(); setSel(newPos.name.trim());
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <div className="overflow-hidden rounded-2xl border border-white/10" style={card}>
          {positions.map((p) => (
            <button key={p} onClick={() => { if (dirty && p !== sel) { toast.error("Save or undo your changes first"); return; } setSel(p); }}
              className={`flex w-full items-center justify-between gap-2 border-b border-white/5 px-3 py-2.5 text-left text-xs last:border-0 ${p === sel ? "bg-white/[0.08] text-white" : "text-white/70 hover:bg-white/[0.03]"}`}>
              <span className="min-w-0 truncate">{positionName(p, scope.firmType)}{customPositions().some((c) => c.name.toLowerCase() === p.toLowerCase()) && <span className="ml-1.5 text-[9px] text-sky-300">edited</span>}</span>
              <span className="shrink-0 text-[10px] text-white/40"><Users className="mr-0.5 inline h-3 w-3" />{people(p)}</span>
            </button>
          ))}
        </div>
        {canManage && (newPos ? (
          <div className="space-y-2 rounded-2xl border border-white/10 p-3" style={card}>
            <input className={input} placeholder="New position name" value={newPos.name} onChange={(e) => setNewPos({ ...newPos, name: e.target.value })} />
            <label className="block text-[11px] text-white/50">Start from
              <select className={`${input} mt-1`} value={newPos.from} onChange={(e) => setNewPos({ ...newPos, from: e.target.value })}>{positions.filter((p) => !isOwnerPosition(p)).map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
            <div className="flex gap-2"><button onClick={create} className={primary} style={primaryBg}>Add position</button><button onClick={() => setNewPos(null)} className={small}>Cancel</button></div>
          </div>
        ) : <button onClick={() => setNewPos({ name: "", from: positions.find((p) => !isOwnerPosition(p)) || positions[0] })} className={`${small} w-full`}><Plus className="mr-1 inline h-3.5 w-3.5" />New position</button>)}
        {canManage && hiddenPositions().length > 0 && (
          <div className="rounded-2xl border border-white/10 p-3 text-[11px] text-white/50" style={card}>
            <p className="mb-1">Removed positions</p>
            {hiddenPositions().map((h) => (
              <div key={h.id || h.name} className="flex items-center justify-between gap-2 py-0.5"><span className="truncate">{h.name}</span>
                <button className="text-sky-300 hover:underline" onClick={async () => { const { error } = await db.from("firm_positions").update({ archived: false }).eq("id", h.id); if (error) toast.error(error.message); else { toast.success(`${h.name} is back`); reload(); } }}>Restore</button></div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 p-4" style={card}>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && !owner ? <input className={`${input} max-w-xs font-semibold`} value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} aria-label="Position name" />
            : <p className="text-sm font-semibold text-white">{sel}</p>}
          <span className="text-[11px] text-white/45">{people(sel)} {people(sel) === 1 ? "person" : "people"}</span>
          <div className="ml-auto flex gap-1.5">
            {isAdmin && <button onClick={() => setViewAs(viewAs === sel ? null : sel)} className={small}><Eye className="mr-1 inline h-3.5 w-3.5" />{viewAs === sel ? "Stop preview" : "Preview"}</button>}
            {canManage && !owner && customPositions().some((c) => c.name.toLowerCase() === sel.toLowerCase()) && isBuiltin(scope.firmType, sel) && <button onClick={resetToBuiltin} className={small}>Reset</button>}
            {canManage && !owner && <button onClick={hide} className={small} title="Remove this position from the list"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove</button>}
          </div>
        </div>
        {owner ? <p className="text-xs text-white/55">The owner always sees everything in the package and manages the team. Hand ownership over from the People tab.</p> : <>
          <div className="grid gap-2 sm:grid-cols-3">
            <Flag label="Works only their own leads" hint="Their Dialer, My Leads and calendar; they can't see others' leads." on={draft.own_leads_only} locked={lockedOwnLeads(sel) || !canManage} onChange={(v) => edit({ own_leads_only: v, sells: v || draft.sells })} />
            <Flag label="Also gets the sales tools" hint="Dialer, leads and calendar, and keeps everything else." on={draft.sells || draft.own_leads_only} locked={draft.own_leads_only || !canManage} onChange={(v) => edit({ sells: v })} />
            <Flag label="Manages the team" hint="Adds people, changes access and sees History." on={draft.manages_team} locked={lockedManager(sel) || !canManage} onChange={(v) => edit({ manages_team: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] text-white/55">Opens on
              <select disabled={!canManage} className={`${input} mt-1`} value={draft.home || ""} onChange={(e) => edit({ home: e.target.value || null })}>
                <option value="">{draft.own_leads_only || draft.sells ? "My Work (default)" : "Dashboard (default)"}</option>
                {draft.sells || draft.own_leads_only ? <option value="my">My Pipeline</option> : null}
                {reachable.map((k) => { const mod = groups.flatMap((g) => g.modules).find((x) => x.key === k)!; return <option key={k} value={mod.path || ""}>{mod.title}</option>; })}
              </select></label>
            <div className="text-[11px] text-white/55">Pinned at the top of their sidebar
              <div className="mt-1 flex min-h-[2.4rem] flex-wrap gap-1 rounded-lg border border-white/10 bg-white/[0.02] p-1.5">
                {(draft.nav_order || []).length === 0 && <span className="px-1 py-0.5 text-white/35">Pin pages below with <Pin className="inline h-3 w-3" /></span>}
                {(draft.nav_order || []).map((k, i, arr) => (
                  <span key={k} className="inline-flex items-center gap-1 rounded-md bg-sky-400/10 px-1.5 py-0.5 text-sky-100">{titleOf(k)}
                    {canManage && <>{i > 0 && <button aria-label="Move up" onClick={() => { const a = [...arr]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; edit({ nav_order: a }); }}><ArrowUp className="h-3 w-3" /></button>}
                      {i < arr.length - 1 && <button aria-label="Move down" onClick={() => { const a = [...arr]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; edit({ nav_order: a }); }}><ArrowDown className="h-3 w-3" /></button>}
                      <button aria-label="Unpin" onClick={() => edit({ nav_order: arr.filter((x) => x !== k) })}><X className="h-3 w-3" /></button></>}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-3">
            {groups.map((g) => (
              <div key={g.label}>
                <div className="mb-1 flex items-center justify-between"><p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{g.label}</p>
                  {canManage && <button className="text-[10px] text-white/40 hover:text-white" onClick={() => {
                    const keys = g.modules.map((m) => m.key); const allOn = keys.every((k) => reachable.includes(k));
                    edit({ modules: allOn ? (draft.modules || []).filter((k) => !(keys as string[]).includes(k)) : [...new Set([...(draft.modules || []), ...keys])] });
                  }}>{g.modules.every((m) => reachable.includes(m.key)) ? "None" : "All"}</button>}</div>
                <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
                  {g.modules.map((mod) => {
                    const on = reachable.includes(mod.key); const pinned = (draft.nav_order || []).includes(mod.key);
                    return (
                      <div key={mod.key} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[12px] ${on ? "border-sky-400/25 bg-sky-400/[0.06] text-white" : "border-white/5 text-white/45"}`}>
                        <label className="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" disabled={!canManage} checked={on} onChange={(e) => edit({ modules: toggle(draft.modules || [], mod.key, e.target.checked), nav_order: e.target.checked ? draft.nav_order : (draft.nav_order || []).filter((k) => k !== mod.key) })} />
                          <mod.icon className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--nl-neon))]" /><span className="truncate">{mod.title}</span></label>
                        {canManage && on && <button aria-label={pinned ? `Unpin ${mod.title}` : `Pin ${mod.title}`} onClick={() => edit({ nav_order: pinned ? (draft.nav_order || []).filter((k) => k !== mod.key) : [...(draft.nav_order || []), mod.key] })}
                          className={pinned ? "text-sky-300" : "text-white/25 hover:text-white/70"}><Pin className="h-3.5 w-3.5" /></button>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {canManage && <div className="sticky bottom-2 flex items-center justify-end gap-2 rounded-xl border border-white/10 p-2" style={{ background: "hsl(218 38% 11% / .95)" }}>
            {dirty && <span className="mr-auto text-[11px] text-amber-200">Unsaved changes</span>}
            <button disabled={!dirty || busy} onClick={() => { setDraft(positionRow(sel, customPositions(), allKeys)); setName(sel); setDirty(false); }} className={small}>Undo</button>
            <button disabled={!dirty || busy} onClick={save} className={primary} style={primaryBg}>{busy ? "Saving…" : "Save position"}</button>
          </div>}
          <p className="text-[10px] text-white/35">Changes apply the next time each person opens the app. {rwNote}</p>
        </>}
      </div>
    </div>
  );
}
const rwNote = "Anyone who works only their own leads never sees other people's leads, whatever pages they have.";

function Flag({ label, hint, on, locked, onChange }: { label: string; hint: string; on: boolean; locked?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 ${on ? "border-sky-400/25 bg-sky-400/[0.05]" : "border-white/10"} ${locked ? "opacity-70" : "cursor-pointer"}`}>
      <input type="checkbox" className="mt-0.5" checked={on} disabled={locked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="block text-[12px] text-white/85">{label}</span><span className="block text-[10px] text-white/45">{hint}</span></span>
    </label>
  );
}

// ── Teams ──
function Teams({ members, teams, canManage, reload }: { members: TeamMember[]; teams: Team[]; canManage: boolean; reload: () => void }) {
  const scope = getAccountScope()!;
  const [name, setName] = useState("");
  const people = members.filter((m) => m.user_id && m.status !== "paused");
  const add = async () => {
    const n = name.trim(); if (!n) return;
    const { error } = await db.from("nl_sales_teams").insert({ client_id: scope.clientId, name: n });
    if (error) { toast.error(error.message); return; }
    setName(""); toast.success(`${n} created`); reload();
  };
  const upTeam = async (t: Team, v: Partial<Team>) => { const { error } = await db.from("nl_sales_teams").update(v).eq("id", t.id); if (error) toast.error(error.message); else reload(); };
  const del = async (t: Team) => {
    const { error: e1 } = await db.from("firm_team_members").update({ team_id: null }).eq("client_id", scope.clientId).eq("team_id", t.id);
    const { error } = e1 ? { error: e1 } : await db.from("nl_sales_teams").delete().eq("id", t.id);
    if (error) toast.error(error.message); else { toast.success(`${t.name} deleted; its people have no team now`); reload(); }
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-white/50">Group people into teams, like an office or a region, each with a manager. Team numbers show on Statistics; put people on a team from the People tab.</p>
      {canManage && <div className="flex gap-2"><input className={`${input} max-w-xs`} placeholder="New team name, e.g. East office" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} className={primary} style={primaryBg}><Plus className="mr-1 inline h-3.5 w-3.5" />Add team</button></div>}
      {teams.length === 0 ? <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/45" style={card}>No teams yet. Small firms often don't need any.</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {teams.map((t) => {
            const mine = members.filter((m) => m.team_id === t.id);
            return (
              <div key={t.id} className="rounded-2xl border border-white/10 p-4" style={card}>
                <div className="flex items-center gap-2">
                  {canManage ? <input defaultValue={t.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== t.name && upTeam(t, { name: e.target.value.trim() })} className="flex-1 bg-transparent text-sm font-semibold text-white outline-none" aria-label="Team name" />
                    : <p className="flex-1 text-sm font-semibold text-white">{t.name}</p>}
                  {canManage && <button onClick={() => del(t)} aria-label={`Delete ${t.name}`} className="text-white/35 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
                <label className="mt-2 block text-[11px] text-white/50">Manager
                  <select disabled={!canManage} className={`${input} mt-1`} value={t.manager_user_id || ""} onChange={(e) => upTeam(t, { manager_user_id: e.target.value || null })}>
                    <option value="">No manager</option>{people.map((m) => <option key={m.user_id!} value={m.user_id!}>{m.full_name || m.email}</option>)}
                  </select></label>
                <p className="mt-2 text-[11px] text-white/45">{mine.length ? mine.map((m) => m.full_name || m.email).join(", ") : "No one on this team yet."}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── History ──
function History({ members, names }: { members: TeamMember[]; names: Record<string, string> }) {
  const scope = getAccountScope()!;
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [kind, setKind] = useState<"all" | HistoryItem["kind"]>("all");
  const [person, setPerson] = useState("");
  useEffect(() => {
    (async () => {
      const [{ data: ch }, { data: lg }] = await Promise.all([
        db.from("firm_change_log").select("changed_at, table_name, action, changed_by, row_id, before, after").in("table_name", ["firm_team_members", "firm_positions", "nl_sales_teams"]).order("changed_at", { ascending: false }).limit(3000),
        db.from("firm_login_log").select("signed_in_at, user_id, aal").order("signed_in_at", { ascending: false }).limit(3000),
      ]);
      setItems(historyItems((ch || []) as ChangeRow[], (lg || []) as LoginRow[], names));
    })();
  }, [names]);
  const m = members.find((x) => x.id === person);
  const label = m ? m.full_name || m.email : "";
  const shown = (items || []).filter((i) => (kind === "all" || i.kind === kind) && (!m || i.text.includes(label) || i.who === label));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${input} w-auto`} value={kind} onChange={(e) => setKind(e.target.value as any)} aria-label="Kind">
          <option value="all">Everything</option><option value="team">People changes</option><option value="access">Access changes</option><option value="login">Sign-ins</option>
        </select>
        <select className={`${input} w-auto`} value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Person">
          <option value="">Everyone</option>{members.map((x) => <option key={x.id} value={x.id}>{x.full_name || x.email}</option>)}
        </select>
        <button disabled={!items} onClick={() => download(`${scope.name} team history.csv`, historyCsv(shown))} className={`${small} ml-auto`}><Download className="mr-1 inline h-3.5 w-3.5" />CSV</button>
      </div>
      <div className="rounded-2xl border border-white/10" style={card}>
        {!items ? <p className="p-6 text-center text-sm text-white/40">Loading…</p> : shown.length === 0 ? <p className="p-6 text-center text-sm text-white/45">Nothing yet.</p> : (
          <ul className="divide-y divide-white/5">
            {shown.slice(0, 400).map((i, n) => (
              <li key={n} className="flex items-start gap-3 px-4 py-2.5 text-[12px]">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${i.kind === "login" ? "bg-emerald-400/70" : i.kind === "access" ? "bg-amber-300/80" : "bg-sky-400/80"}`} />
                <span className="min-w-0 flex-1 text-white/80">{i.text}{i.kind !== "login" && i.who ? <span className="text-white/40"> · by {i.who}</span> : null}</span>
                <span className="shrink-0 text-[10px] text-white/40">{new Date(i.at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-[10px] text-white/35">Every change is kept permanently and can't be edited. Your marketing team sees the same record.</p>
    </div>
  );
}
