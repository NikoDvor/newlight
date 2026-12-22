// Positions & Access (Dec 15 2026): the firm's team by position, what each position can open, and setting the
// team up: add people (or pull them from Activation Meeting (4)), pick their position, send their invite.
// Invites use the invite-user function (NewLight admins, or the firm's owner/managers for their own firm); a person's position decides their access.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Mail, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { ALL_ACCESS, firmNav, firmPositions, isSalesperson, positionAccess } from "@/lib/firmModules";
import { setViewAs, useViewAs } from "@/lib/firmViewAs";
import { inviteRoleFor, memberTitle, rosterNotAdded, useFirmSession, validEmail, type RosterPerson, type TeamMember } from "@/lib/firmTeam";
import { repWords } from "@/lib/firmWorkspace";
import { calendarForInvitee } from "@/lib/firmGoLive";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.7)" };
const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]/50 focus:outline-none";
const STATUS: Record<TeamMember["status"], { l: string; c: string }> = {
  added: { l: "Not invited", c: "text-white/50 border-white/10" },
  invited: { l: "Invited", c: "text-amber-200 border-amber-400/30" },
  active: { l: "Active", c: "text-emerald-300 border-emerald-400/30" },
  removed: { l: "Removed", c: "text-white/30 border-white/10" },
};

export default function FirmPositions() {
  const scope = getAccountScope()!;
  const { isAdmin, user } = useWorkspace();
  const { canManageTeam } = useFirmSession();
  const viewAs = useViewAs();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [roster, setRoster] = useState<RosterPerson[]>([]);
  const [adding, setAdding] = useState<(RosterPerson & { title?: string; sells?: boolean }) | null>(null);
  const rw = repWords(scope.firmType);
  const [busy, setBusy] = useState<string | null>(null);

  const positions = useMemo(() => firmPositions(scope.firmType), [scope.firmType]);
  const pkgModules = useMemo(() => firmNav(scope.firmType, scope.steps).flatMap((g) => g.modules), [scope.firmType, scope.steps]);

  const load = useCallback(async () => {
    const [{ data: m }, { data: d }] = await Promise.all([
      db.from("firm_team_members").select("*").neq("status", "removed").order("created_at"),
      db.from("activation_drafts").select("form_data").eq("draft_name", "firm-form-4").maybeSingle(),
    ]);
    setMembers((m || []) as TeamMember[]);
    setRoster(((d?.form_data?.firm4?.team || []) as RosterPerson[]).filter((p) => p.name || p.email));
  }, []);
  useEffect(() => { load(); }, [load]);

  const fromForm4 = useMemo(() => rosterNotAdded(roster, members || []), [roster, members]);
  const byPosition = (p: string) => (members || []).filter((m) => m.position === p);

  const save = async (p: RosterPerson & { title?: string; sells?: boolean }) => {
    const email = (p.email || "").trim();
    if (!validEmail(email)) { toast.error("Enter a valid email"); return; }
    if (!p.role) { toast.error("Pick a position"); return; }
    setBusy("add");
    const { error } = await db.from("firm_team_members").insert({ full_name: (p.name || "").trim() || null, email, phone: (p.phone || "").trim() || null, position: p.role, license: p.license || null, states: p.states || null,
      title: (p.title || "").trim() || null, sells: !isSalesperson(p.role) && !!p.sells });
    setBusy(null);
    if (error) { toast.error(/duplicate|unique/i.test(error.message) ? "That email is already on the team" : error.message); return; }
    toast.success(`${p.name || email} added as ${p.role}`);
    setAdding(null);
    load();
  };

  const setPosition = async (m: TeamMember, position: string) => {
    const { error } = await db.from("firm_team_members").update({ position, updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) toast.error(error.message); else { toast.success(`${m.full_name || m.email} is now ${position}`); load(); }
  };

  // Dec 22 2026: a person's own job title, and "works their own leads" for positions that aren't sales seats.
  const patch = async (m: TeamMember, v: Partial<Pick<TeamMember, "title" | "sells">>, done: string) => {
    const { error } = await db.from("firm_team_members").update({ ...v, updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) toast.error(error.message);
    else {
      toast.success(done);
      if (v.sells) await calendarForInvitee("sells", m.user_id, m.full_name || m.email, true);
      load();
    }
  };

  const remove = async (m: TeamMember) => {
    if (!window.confirm(`Remove ${m.full_name || m.email} from the team? Their access to ${scope.name} ends.`)) return;
    const { error } = await db.from("firm_team_members").update({ status: "removed", updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) toast.error(error.message); else { toast.success("Removed from the team"); load(); }
  };

  const invite = async (m: TeamMember) => {
    setBusy(m.id);
    const { data, error } = await supabase.functions.invoke("invite-user", {
      body: { email: m.email, role: inviteRoleFor(m.position), full_name: m.full_name || undefined, position: memberTitle(m), phone: m.phone || undefined },
    });
    if (error || data?.error) { setBusy(null); toast.error(data?.error || error?.message || "Invite failed"); return; }
    await db.from("firm_team_members").update({
      status: m.status === "active" ? "active" : "invited", invited_at: new Date().toISOString(), invited_by: user?.id || null,
      user_id: data?.user_id || m.user_id || null, updated_at: new Date().toISOString(),
    }).eq("id", m.id);
    // Dec 16 2026: salespeople and the owner get their calendar and booking link at the invite, not on first visit.
    await calendarForInvitee(m.position, (data as any)?.user_id || m.user_id, m.full_name || m.email, !!m.sells);
    setBusy(null);
    const text = data?.sms_status === "sent" ? " and texted" : data?.sms_status && data.sms_status !== "sent" ? ` (text: ${data.sms_status})` : "";
    toast.success(data?.invite_email_sent === false ? `Account ready, but the email didn't send${text}. Use Resend.` : `Invite emailed to ${m.email}${text}`);
    load();
  };

  return (
    <div className="space-y-6">
      <NewLightHero title="Positions & Access" subtitle="Your team by position. Each position opens only what the job needs.">
        {canManageTeam && (
          <button onClick={() => setAdding({ name: "", email: "", role: "", license: "", states: "" })} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
            <UserPlus className="h-3.5 w-3.5" /> Add person
          </button>
        )}
      </NewLightHero>

      {adding && (
        <div className="rounded-2xl border border-[hsl(211,96%,60%)]/30 p-4 sm:p-5" style={card}>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-white">Add a person</p>
            <button onClick={() => setAdding(null)} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={input} placeholder="Full name" value={adding.name || ""} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
            <input className={input} placeholder="Email" type="email" value={adding.email || ""} onChange={(e) => setAdding({ ...adding, email: e.target.value })} />
            <input className={input} placeholder="Mobile, for the invite text (optional)" type="tel" value={adding.phone || ""} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} />
            <select className={input} value={adding.role || ""} onChange={(e) => setAdding({ ...adding, role: e.target.value })}>
              <option value="">Position…</option>
              {positions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <input className={input} placeholder="Job title they use, e.g. Wealth advisor (optional)" value={adding.title || ""} onChange={(e) => setAdding({ ...adding, title: e.target.value })} />
            <input className={input} placeholder={scope.firmType === "insurance" ? "License number (optional)" : scope.firmType === "recruiter" ? "Licenses or certifications (optional)" : "CRD / licenses (optional)"} value={adding.license || ""} onChange={(e) => setAdding({ ...adding, license: e.target.value })} />
            <input className={input} placeholder="Licensed states, e.g. CA, TX (optional)" value={adding.states || ""} onChange={(e) => setAdding({ ...adding, states: e.target.value })} />
          </div>
          {adding.role && <p className="mt-3 text-xs text-white/50">{adding.role}: {positionAccess(adding.role).why}{isSalesperson(adding.role) ? ` Shows as a ${rw.oneLower} on the sales board.` : ""}</p>}
          {adding.role && !isSalesperson(adding.role) && (
            <label className="mt-2 flex items-center gap-2 text-xs text-white/70">
              <input type="checkbox" checked={!!adding.sells} onChange={(e) => setAdding({ ...adding, sells: e.target.checked })} />
              Also works their own leads (dialer, leads, calendar, sales board). Keeps everything else they see.
            </label>
          )}
          <div className="mt-4 flex gap-2">
            <button disabled={busy === "add"} onClick={() => save(adding)} className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>Add to team</button>
            <button onClick={() => setAdding(null)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70">Cancel</button>
          </div>
          <p className="mt-2 text-[11px] text-white/40">Adding doesn't email anyone. Send the invite from the team list when you're ready.</p>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-white">Team <span className="text-white/40">· {(members || []).length}</span></p>
          <p className="text-[11px] text-white/40">{canManageTeam ? "Invites send a branded email with a setup link" : "Set up by your firm and NewLight"}</p>
        </div>
        {members === null ? <p className="mt-3 text-sm text-white/40">Loading…</p> : members.length === 0 ? (
          <p className="mt-3 text-sm text-white/45">No one on the team yet.{fromForm4.length ? " Add the people from Activation Meeting (4) below, or add someone new." : ""}</p>
        ) : (
          <div className="mt-2 divide-y divide-white/5">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-sm text-white">{m.full_name || m.email}{m.title ? <span className="ml-2 text-xs text-white/55">{m.title}</span> : null}</p>
                  <p className="truncate text-xs text-white/45">{[m.email, m.phone, m.license, m.states].filter(Boolean).join(" · ")}</p>
                  {canManageTeam && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <input aria-label={`Job title for ${m.full_name || m.email}`} defaultValue={m.title || ""} placeholder="Job title (optional)"
                        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (m.title || "")) patch(m, { title: v || null }, v ? `Title set to ${v}` : "Title cleared"); }}
                        className="w-48 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-white/80 placeholder:text-white/30" />
                      {isSalesperson(m.position) ? <span className="text-[11px] text-white/45">Sales seat: own leads only</span> : (
                        <label className="flex items-center gap-1.5 text-[11px] text-white/60">
                          <input type="checkbox" checked={!!m.sells} onChange={(e) => patch(m, { sells: e.target.checked }, e.target.checked ? `${m.full_name || m.email} now works their own leads too` : "Removed from the sales tools")} />
                          Also works own leads
                        </label>
                      )}
                    </div>
                  )}
                </div>
                {canManageTeam ? (
                  <select aria-label={`Position for ${m.full_name || m.email}`} value={m.position} onChange={(e) => setPosition(m, e.target.value)} className="max-w-[14rem] rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white/80">
                    {!positions.includes(m.position) && <option value={m.position}>{m.position}</option>}
                    {positions.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                ) : <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/70">{m.position}</span>}
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[m.status].c}`}>{STATUS[m.status].l}</span>
                {canManageTeam && m.status !== "active" && (
                  <button disabled={busy === m.id} onClick={() => invite(m)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75 hover:text-white disabled:opacity-50">
                    <Mail className="h-3.5 w-3.5" /> {m.status === "added" ? "Send invite" : "Resend"}
                  </button>
                )}
                {canManageTeam && (
                  <button onClick={() => remove(m)} aria-label={`Remove ${m.full_name || m.email}`} className="rounded-lg p-1.5 text-white/40 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>
                )}
              </div>
            ))}
          </div>
        )}
        {canManageTeam && fromForm4.length > 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-white/10 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">From Activation Meeting (4) · not on the team yet</p>
            {fromForm4.map((p) => (
              <div key={p.email} className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm text-white/80">{p.name || p.email} <span className="text-xs text-white/40">· {p.role || "no position"}</span></p>
                <button onClick={() => setAdding({ ...p, role: p.role && positions.includes(p.role) ? p.role : "" })} className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white/75 hover:text-white">Add</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {positions.map((p) => {
          const { access, why } = positionAccess(p);
          const mods = access === ALL_ACCESS ? pkgModules : pkgModules.filter((m) => access.includes(m.key));
          const ppl = byPosition(p);
          const active = viewAs === p;
          return (
            <div key={p} className={`rounded-2xl border p-4 sm:p-5 ${active ? "border-amber-400/40" : "border-white/10"}`} style={card}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{p}</p>
                  <p className="mt-0.5 text-xs text-white/50">{why}</p>
                </div>
                {isAdmin && (
                  <button onClick={() => setViewAs(active ? null : p)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${active ? "border-amber-400/40 text-amber-200" : "border-white/15 text-white/70 hover:text-white"}`}>
                    <Eye className="h-3.5 w-3.5" /> {active ? "Stop preview" : "Preview"}
                  </button>
                )}
              </div>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-white/40">
                {access === ALL_ACCESS ? "Everything in the package" : `${mods.length} module${mods.length === 1 ? "" : "s"}`}
                {ppl.length > 0 && <span className="ml-2 normal-case tracking-normal text-white/50">· {ppl.map((x) => (x.full_name || x.email) + (x.title ? ` (${x.title})` : "")).join(", ")}</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {mods.map((m) => (
                  <span key={m.key} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-white/70" style={{ background: "hsla(211,96%,56%,.08)" }}>
                    <m.icon className="h-3 w-3 text-[hsl(var(--nl-neon))]" />{m.title}
                  </span>
                ))}
                {mods.length === 0 && <span className="text-[11px] text-white/40">Nothing in this package yet.</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
