// Firm Settings (Dec 16 2026): what NewLight's admin Settings has, in the firm's words, plus what a firm needs:
// next payment with a live countdown and the full billing plan, the package, and the team's logins.
// Logins show status only (never passwords): send an invite or a password-reset email from here.
import { TourButton } from "@/components/guide/GuideTour";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, KeyRound, Mail, Palette, Shield, ShieldCheck, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { moduleAllowed } from "@/lib/firmAdminNav";
import { useFirmSession, inviteRoleFor } from "@/lib/firmTeam";
import { PACKAGES } from "@/lib/subAccountPlan";
import { countdown, nextPayment } from "@/lib/firmBilling";
import { ClientPlan } from "@/components/packages/PlanAccount";
import { useFirmPlan, useNow } from "@/components/firm/FirmPayment";
import { calendarForInvitee } from "@/lib/firmGoLive";
import { FirmDataExport } from "@/components/firm/FirmDataExport";
import FirmMyProfileCard from "@/components/firm/FirmMyProfileCard";

const db = supabase as any;
const TYPE: Record<string, string> = { ria: "RIA", advisor: "Advisor (broker-dealer)", hybrid: "Hybrid", insurance: "Insurance", recruiter: "Recruiter", agency: "Marketing agency" };
const box = "rounded-2xl border border-white/10 p-5";
const boxBg = { background: "hsla(218,42%,10%,.7)" };
const H = ({ id, children }: { id?: string; children: React.ReactNode }) => <h2 id={id} className="scroll-mt-24 text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">{children}</h2>;
const fmtDate = (ymd: string) => new Date(ymd.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const ago = (iso: string | null) => {
  if (!iso) return "Never";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};

function NextPaymentCard() {
  const { data, isLoading } = useFirmPlan();
  const now = useNow();
  const n = nextPayment(data?.schedule, now);
  if (isLoading) return <div className={box} style={boxBg}><p className="text-sm text-white/40">Loading billing…</p></div>;
  if (!data?.plan) return <div className={box} style={boxBg}><p className="text-sm text-white/60">No billing plan is set up for this account yet. NewLight adds it when your agreement is signed.</p></div>;
  if (!n) return <div className={box} style={boxBg}><p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" />You're all paid up. Nothing is due right now.</p></div>;
  const late = n.state === "overdue" || n.state === "failed";
  const soon = n.state === "due";
  const tone = late ? "border-red-500/60 bg-red-600/15" : soon ? "border-amber-400/50 bg-amber-400/10" : "border-white/10";
  const parts = countdown(n.msLeft).replace("overdue ", "").split(" ");
  return (
    <div className={`rounded-2xl border p-5 ${tone}`} style={late || soon ? undefined : boxBg}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] ${late ? "text-red-300" : soon ? "text-amber-200" : "text-white/50"}`}>
            {late ? <AlertTriangle className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
            {n.state === "failed" ? "Payment failed" : late ? "Payment overdue" : "Next payment due"}
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{n.row.amount != null ? `$${Number(n.row.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "Calculated monthly"}</p>
          <p className="mt-1 text-sm text-white/70">{n.row.label} · due {fmtDate(n.row.due_date)} · {n.row.method === "wire" ? "bank wire" : "automatic charge"}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">{late ? "Overdue by" : "Time left"}</p>
          <div className="mt-1 flex gap-1.5">
            {parts.map((p) => (
              <div key={p.slice(-1)} className={`min-w-[52px] rounded-lg px-2 py-1.5 text-center ${late ? "bg-red-600/30" : "bg-white/[0.06]"}`}>
                <p className="font-mono text-lg font-bold tabular-nums text-white">{p.slice(0, -1)}</p>
                <p className="text-[10px] uppercase text-white/40">{{ d: "days", h: "hrs", m: "min", s: "sec" }[p.slice(-1)]}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface Member { id: string; full_name: string; email: string; phone: string | null; position: string; status: string; user_id: string | null; invited_at: string | null }
interface Login { member_id: string; has_login: boolean; confirmed: boolean; last_sign_in_at: string | null }

function TeamLogins() {
  const navigate = useNavigate();
  const { isAdmin } = useWorkspace();
  const { canManageTeam } = useFirmSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [logins, setLogins] = useState<Record<string, Login>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [recent, setRecent] = useState<{ signed_in_at: string; user_id: string; aal: string | null }[]>([]);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_team_members").select("id, full_name, email, phone, position, status, user_id, invited_at").neq("status", "removed").order("full_name");
    setMembers(data || []);
    // Dec 23 2026 (Phase 1): sign-in history with the two-step result, for managers.
    db.from("firm_login_log").select("signed_in_at, user_id, aal").order("signed_in_at", { ascending: false }).limit(20).then(({ data: r }: any) => setRecent(r || []), () => {});
    const { data: l } = await db.rpc("firm_team_logins", {});
    setLogins(Object.fromEntries(((l || []) as Login[]).map((x) => [x.member_id, x])));
  }, []);
  useEffect(() => { load(); }, [load]);
  const invite = async (m: Member) => {
    setBusy(m.id);
    const { data, error } = await supabase.functions.invoke("invite-user", { body: { email: m.email, role: inviteRoleFor(m.position), full_name: m.full_name, position: m.position, phone: m.phone } });
    setBusy(null);
    if (error || (data as any)?.error) { toast.error((data as any)?.error || error?.message || "Invite failed"); return; }
    await db.from("firm_team_members").update({ status: "invited", invited_at: new Date().toISOString(), user_id: (data as any)?.user_id || m.user_id }).eq("id", m.id);
    // Dec 16 2026: salespeople and the owner get their calendar and booking link at the invite, not on first visit.
    await calendarForInvitee(m.position, (data as any)?.user_id || m.user_id, m.full_name || m.email);
    toast.success(`Invite sent to ${m.email}`); load();
  };
  const reset = async (m: Member) => {
    setBusy(m.id);
    const { error } = await supabase.auth.resetPasswordForEmail(m.email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(null);
    if (error) toast.error(error.message); else toast.success(`Password reset email sent to ${m.email}`);
  };
  const state = (m: Member) => {
    const l = logins[m.id];
    if (l?.confirmed) return { label: "Active login", cls: "text-emerald-300 border-emerald-400/30" };
    if (l?.has_login || m.status === "invited") return { label: "Invited, not set up", cls: "text-amber-200 border-amber-400/30" };
    return { label: "No login yet", cls: "text-white/50 border-white/10" };
  };
  return (
    <div className={box} style={boxBg}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <H id="team">Team logins</H>
        <button onClick={() => navigate("/firm/positions")} className="text-xs font-semibold text-[hsl(var(--nl-neon))] hover:underline">Manage team & access →</button>
      </div>
      <p className="mt-1 text-xs text-white/40">Everyone signs in with their own email on your sign-in page (Settings → Branding has the link). Passwords are never shown or shared; send a reset email instead. Add people, change positions and pages in Team & Access.</p>
      {members === null ? <p className="mt-3 text-sm text-white/40">Loading…</p> : !members.length ? <p className="mt-3 text-sm text-white/60">No one on the team yet.</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-white/40"><th className="py-2 pr-3">Name</th><th className="pr-3">Login email</th><th className="pr-3">Position</th><th className="pr-3">Status</th><th className="pr-3">Last sign-in</th><th /></tr></thead>
            <tbody>
              {members.map((m) => {
                const s = state(m); const l = logins[m.id];
                return (
                  <tr key={m.id} className="border-t border-white/5 text-white/85">
                    <td className="py-2 pr-3 font-medium">{m.full_name}</td>
                    <td className="pr-3 text-white/70">{m.email}</td>
                    <td className="pr-3 text-white/70">{m.position}</td>
                    <td className="pr-3"><span className={`rounded-full border px-2 py-0.5 text-[11px] ${s.cls}`}>{s.label}</span></td>
                    <td className="pr-3 text-white/60">{l ? ago(l.last_sign_in_at) : "—"}</td>
                    <td className="py-1.5 text-right">
                      <div className="flex justify-end gap-1.5">
                        {canManageTeam && !l?.confirmed && <button disabled={busy === m.id} onClick={() => invite(m)} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/5"><Mail className="h-3 w-3" />{m.status === "invited" ? "Resend invite" : "Send invite"}</button>}
                        {canManageTeam && l?.confirmed && <button disabled={busy === m.id} onClick={() => reset(m)} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/5"><KeyRound className="h-3 w-3" />Send password reset</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {canManageTeam && <TwoStepSetting />}
      {canManageTeam && recent.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-white/70">Recent sign-ins</p>
          <ul className="mt-1 space-y-0.5 text-[11px] text-white/55">
            {recent.map((r, i) => {
              const who = members?.find((m) => m.user_id === r.user_id);
              // Dec 26 2026: the marketing team's own visits are logged too (support access), shown as such.
              return <li key={i}>{new Date(r.signed_in_at).toLocaleString()} · {who ? `${who.full_name || who.email} · ${r.aal === "aal2" ? "two-step passed" : "password only"}` : "Your marketing team · support access"}</li>;
            })}
          </ul>
        </div>
      )}
      {!canManageTeam && <p className="mt-3 text-[11px] text-white/40">Need someone added? Ask your firm's owner or operations lead.</p>}
    </div>
  );
}

function PlanCard() {
  const scope = getAccountScope()!;
  const [firm, setFirm] = useState<any>(null);
  useEffect(() => { db.from("clients").select("business_name, firm_type, service_package, primary_location, website_url, created_at").maybeSingle().then(({ data }: any) => setFirm(data)); }, []);
  const pkg = PACKAGES.find((p) => p.k === firm?.service_package);
  const rows: [string, string | null | undefined][] = [
    ["Firm", firm?.business_name || scope.name], ["Firm type", TYPE[scope.firmType] || scope.firmType], ["Package", pkg ? `${pkg.l} · ${pkg.blurb.replace(/^Steps [0-9 +]+·\s*/, "")}` : "—"],
    ["Location", firm?.primary_location], ["Website", firm?.website_url],
  ];
  return (
    <div className={box} style={boxBg}>
      <H id="plan">Your plan</H>
      <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><p className="text-[11px] text-white/40">{k}</p><p className="text-sm text-white">{v}</p></div>)}
      </div>
      <p className="mt-3 text-[11px] text-white/40">To change your package or firm details, contact NewLight.</p>
    </div>
  );
}

/** NewLight's client billing view (schedule, wire instructions, guarantee), only when a plan exists. */
function FullPlan({ clientId }: { clientId: string }) {
  const { data } = useFirmPlan();
  if (!data?.plan) return null;
  return <div className="text-white [&_.text-muted-foreground]:text-white/50"><ClientPlan clientId={clientId} /></div>;
}

export default function FirmSettings() {
  const scope = getAccountScope()!;
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { canManageTeam } = useFirmSession();
  useEffect(() => { if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth" }), 300); }, [hash]);
  const tiles = useMemo(() => [
    { title: "My Account", icon: UserCog, desc: "Your email, password and recovery methods", to: "/account-security" },
    { title: "Branding", icon: Palette, desc: `${scope.name}'s logo, colors and app name`, to: "/firm/branding" },
    { title: "Team & Access", icon: Shield, desc: "Positions, access and invites", to: "/firm/positions" },
    { title: "Contact Rules", icon: ShieldCheck, desc: "Calling hours, do-not-call, licensed states and texting registration", to: "/firm/compliance/contact-rules" },
  ].filter((t) => t.to === "/account-security" || moduleAllowed(t.to, scope.steps, scope.firmType)), [scope]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">System Settings</h1>
        <p className="mt-1 text-sm text-white/50">{scope.name}: billing, plan, team logins and account settings</p>
      </div>
      <FirmMyProfileCard />
      <div className="grid gap-4 sm:grid-cols-2">
        {tiles.map((s, i) => (
          <motion.div key={s.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Card onClick={() => navigate(s.to)} className="cursor-pointer border-0 bg-white/[0.04] backdrop-blur-sm transition-colors hover:bg-white/[0.06]">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ background: "hsla(211,96%,60%,.1)" }}><s.icon className="h-5 w-5 text-[hsl(var(--nl-neon))]" /></div>
                <div><p className="text-sm font-medium text-white">{s.title}</p><p className="mt-0.5 text-xs text-white/40">{s.desc}</p></div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
      <div className={box} style={boxBg}>
        <p className="text-sm font-semibold text-white">App tour</p>
        <p className="mt-0.5 mb-3 text-xs text-white/50">Walk through every page you can open, chapter by chapter. It picks up where you left off.</p>
        <TourButton portal="firm" />
      </div>
      {canManageTeam && (
        <section className="space-y-3">
          <H id="billing"><span className="inline-flex items-center gap-1.5"><Clock className="h-3 w-3" />Billing</span></H>
          <NextPaymentCard />
          <FullPlan clientId={scope.clientId} />
        </section>
      )}
      <PlanCard />
      {canManageTeam && <TeamLogins />}
      {canManageTeam && <FirmDataExport />}
    </div>
  );
}

// Dec 23 2026 (Niko): two-step sign-in by email or text code, set here or in Activation Meeting (4).
function TwoStepSetting() {
  const [v, setV] = useState<{ scope: string; method: string } | null>(null);
  useEffect(() => {
    db.from("firm_compliance_settings").select("two_step_scope, two_step_method").maybeSingle()
      .then(({ data }: any) => setV({ scope: data?.two_step_scope || "none", method: data?.two_step_method || "email" }), () => setV({ scope: "none", method: "email" }));
  }, []);
  if (!v) return null;
  const save = async (next: { scope: string; method: string }) => {
    setV(next);
    const { error } = await db.from("firm_compliance_settings").upsert({ client_id: getAccountScope()!.clientId, two_step_scope: next.scope, two_step_method: next.method }, { onConflict: "client_id" });
    if (error) toast.error(error.message); else toast.success("Two-step sign-in saved. It applies at each person's next sign-in.");
  };
  const sel = "rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-xs text-white";
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/70">
      <span className="font-semibold text-white/80">Two-step sign-in:</span>
      <select className={sel} value={v.scope === "all" ? "all" : "owner"} onChange={(e) => save({ ...v, scope: e.target.value })}>
        <option value="owner" className="bg-slate-900">Owner and managers (always on)</option><option value="all" className="bg-slate-900">Every employee</option>
      </select>
      <select className={sel} value={v.method} onChange={(e) => save({ ...v, method: e.target.value })}>
        <option value="email" className="bg-slate-900">Code by email</option><option value="sms" className="bg-slate-900">Code by text message</option>
      </select>
    </div>
  );
}
