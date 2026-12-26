// Getting started (Dec 16 2026): what a firm's owner or manager sees at the top of the firm dashboard until
// the account is set up. Each step checks real data and links to the page that does it. Hidden once every
// step is done, or when dismissed (per firm, this browser). Pure step logic tested in src/test/firmGetStarted.test.ts.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronRight, Circle, Rocket, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";

export interface SetupFacts {
  branded: boolean; teamInvited: number; teamTotal: number; calendar: boolean; approvedWording: number;
  registryOk: boolean; a2p: string | null; leads: number; sells: boolean;
}
export interface SetupStep { k: string; title: string; why: string; done: boolean; to: string; newlight?: boolean }

export function setupSteps(f: SetupFacts): SetupStep[] {
  const steps: SetupStep[] = [
    { k: "brand", title: "Your logo, colors and app", why: "Your team and your clients see your brand.", done: f.branded, to: "/firm/branding", newlight: true },
    { k: "team", title: "Team logins sent", newlight: true, why: f.teamTotal > 1 ? `${f.teamInvited} of ${f.teamTotal} people invited.` : "Add each person with their position; the position decides what they can open.", done: f.teamTotal > 1 && f.teamInvited >= f.teamTotal - 1, to: "/firm/positions" },
  ];
  if (f.sells) steps.push(
    { k: "calendar", title: "Calendars and booking links", why: "Meetings book straight onto each calendar from one link.", done: f.calendar, to: "/firm/my/calendar", newlight: true },
    { k: "wording", title: "Approve the reminder wording we wrote", why: "Your one step: confirmations and reminders only send wording your compliance lead approved.", done: f.approvedWording > 0, to: "/firm/compliance/library" },
    { k: "registry", title: "Do Not Call registry check", why: "We run it every month on your registry account; the Dialer enforces it.", done: f.registryOk, to: "/firm/compliance/contact-rules", newlight: true },
    { k: "leads", title: "First leads loaded", why: "We import your list or load the pool; your salespeople claim from it.", done: f.leads > 0, to: "/firm/sales/lead-sourcing", newlight: true },
    { k: "texting", title: "Texting registration", why: f.a2p === "approved" ? "Approved." : f.a2p === "submitted" ? "Submitted: carriers usually take one to three weeks." : "NewLight registers your texting number. Email reminders work in the meantime.", done: f.a2p === "approved", to: "/firm/compliance/contact-rules", newlight: true },
  );
  return steps;
}

const KEY = (id: string) => `nl-getstarted-hide-${id}`;

export default function FirmGetStarted() {
  const navigate = useNavigate();
  const { isAdmin } = useWorkspace();
  const scope = getAccountScope();
  const [steps, setSteps] = useState<SetupStep[] | null>(null);
  const [hidden, setHidden] = useState(() => { try { return !!scope && localStorage.getItem(KEY(scope.clientId)) === "1"; } catch { return false; } });

  useEffect(() => {
    if (!scope || hidden) return;
    let live = true;
    const db = supabase as any;
    (async () => {
      const [{ data: b }, { data: team }, { count: cal }, { count: wording }, { data: cs }, { count: pool }, { count: mine }] = await Promise.all([
        db.from("client_branding").select("logo_url, dashboard_logo_url, accent_color").maybeSingle(),
        db.from("firm_team_members").select("status, user_id").neq("status", "removed"),
        db.from("bdr_calendars").select("id", { count: "exact", head: true }).not("booking_slug", "is", null),
        db.from("firm_marketing_approvals").select("id", { count: "exact", head: true }).eq("status", "approved").eq("in_library", true),
        db.from("firm_compliance_settings").select("a2p_status, dnc_registry_checked_on, calls_businesses_only").maybeSingle(),
        db.from("firm_lead_pool").select("id", { count: "exact", head: true }),
        db.from("nl_bdr_leads").select("id", { count: "exact", head: true }),
      ]);
      const checked = cs?.dnc_registry_checked_on;
      const registryOk = !!cs?.calls_businesses_only || (!!checked && (Date.now() - new Date(`${checked}T12:00:00Z`).getTime()) / 86400000 <= 31);
      const t = (team || []) as { status: string; user_id: string | null }[];
      const facts: SetupFacts = {
        branded: !!(b?.logo_url || b?.dashboard_logo_url || b?.accent_color), teamTotal: t.length,
        teamInvited: t.filter((m) => m.status === "invited" || m.status === "active").length,
        calendar: (cal || 0) > 0, approvedWording: wording || 0, registryOk, a2p: cs?.a2p_status || null,
        leads: (pool || 0) + (mine || 0), sells: scope.steps.includes(3), // Step 3 (Win the Client) is the firm's own sales team
      };
      if (live) setSteps(setupSteps(facts));
    })().catch(() => { if (live) setSteps(null); });
    return () => { live = false; };
  }, [scope?.clientId, hidden]); // eslint-disable-line react-hooks/exhaustive-deps

  // The NewLight Account showcase is for demos: no setup checklist on it.
  if (!scope || hidden || !steps || scope.firmType === "agency") return null;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const hide = () => { try { localStorage.setItem(KEY(scope.clientId), "1"); } catch { /* storage off */ } setHidden(true); };

  return (
    <div className="mb-6 rounded-2xl border border-sky-400/25 p-4 sm:p-5" style={{ background: "linear-gradient(135deg, hsla(211,96%,40%,.14), hsla(218,42%,10%,.7))" }}>
      <div className="flex items-start gap-3">
        <Rocket className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Setting up {scope.name} <span className="ml-1 text-white/45">· {done} of {steps.length} done</span></p>
          <p className="text-[11px] text-white/50">Your marketing team is doing these for you. The only one that needs you is approving the wording.</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky-400" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
        </div>
        <button onClick={hide} aria-label="Hide getting started" className="rounded-md p-1 text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {steps.map((s) => (
          <button key={s.k} onClick={() => { if (!s.newlight || isAdmin) navigate(s.to); }} className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${s.done ? "border-white/5 opacity-60" : "border-white/10 hover:border-sky-400/40 hover:bg-white/[0.03]"}`}>
            {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />}
            <span className="min-w-0 flex-1">
              <span className={`block text-sm ${s.done ? "text-white/60 line-through" : "text-white"}`}>{s.title}{s.newlight && <span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-white/60">We do this</span>}</span>
              <span className="block text-[11px] text-white/45">{s.why}</span>
            </span>
            {!s.done && (!s.newlight || isAdmin) && <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />}
          </button>
        ))}
      </div>
    </div>
  );
}
