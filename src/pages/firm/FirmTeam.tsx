import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, BadgeCheck, MapPin, Wallet, Target, ChevronDown, Users, KeyRound, Eye, Copy } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./FirmLayout";
import { PageHeader, db, NotReady, Stat } from "./firmUi";
import { useFirmDraft } from "./firmDraftHook";
import { useFirmTemplate } from "./firmTemplateHook";
import { scoreboard } from "@/lib/firmDialRules";
import { periodAt } from "@/lib/periods";
import type { TeamRow } from "@/lib/firmActivation";

/**
 * Firm Salesmen / Team (Dec 15 2026), like NewLight's Salesmen page: one file per person — role, license, states,
 * pay, lead rules and this month's numbers. People come from the activation (Team & pay) and the lead rules.
 */
const SALES = /sales|booker|advisor|agent|producer|principal|owner/i;
interface Person { key: string; name: string; email: string; role: string; license: string; states: string; pay: string; notes: string; rule: any | null; userId: string | null }

export default function FirmTeam() {
  const { firm } = useFirm();
  const { draft } = useFirmDraft(firm.id);
  const won = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items.slice(-1)[0];
  const [rules, setRules] = useState<any[] | null>(null);
  const [seats, setSeats] = useState<any[] | null>(null); // null = portal table not set up yet
  const { isAdmin } = useWorkspace();
  const loadSeats = async () => { const { data, error } = await db.from("firm_reps").select("id, email, full_name, role, user_id, active").eq("client_id", firm.id); setSeats(error ? null : data || []); };
  const [calls, setCalls] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "sales" | "staff">("all");
  const [adding, setAdding] = useState<{ name: string; email: string; portal: boolean } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 90 * 864e5).toISOString();
      const [r, c, m] = await Promise.all([
        db.from("firm_lead_rules").select("*").eq("client_id", firm.id),
        db.from("firm_calls").select("rep_id, outcome, called_at").eq("client_id", firm.id).gte("called_at", since).limit(20000),
        db.from("firm_meetings").select("rep_id, outcome, starts_at, next_stage").eq("client_id", firm.id).gte("starts_at", since).limit(5000),
      ]);
      if (r.error && /does not exist|schema cache/i.test(r.error.message || "")) { setMissing(true); return; }
      setRules(r.data || []); setCalls(c.data || []); setMeetings(m.data || []);
      loadSeats();
    })();
  }, [firm.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const people = useMemo<Person[]>(() => {
    const out: Person[] = [];
    const team = ((draft?.team || []) as TeamRow[]).filter((t) => t.name || t.email);
    const used = new Set<string>();
    for (const t of team) {
      const rule = (rules || []).find((r) => t.email && r.rep_email?.toLowerCase() === t.email.toLowerCase()) || null;
      if (rule) used.add(rule.id);
      out.push({ key: t.email || t.name, name: t.name || t.email, email: t.email, role: t.role, license: t.license, states: t.states, pay: [t.pay_type, t.pay_amount].filter(Boolean).join(" · "), notes: t.notes, rule, userId: rule?.rep_user_id || null });
    }
    for (const r of rules || []) if (!used.has(r.id)) out.push({ key: r.id, name: r.rep_name || r.rep_email, email: r.rep_email, role: "Sales rep", license: "", states: (r.states || []).join(", "), pay: "", notes: "", rule: r, userId: r.rep_user_id });
    return out;
  }, [draft, rules]);

  if (missing) return <><PageHeader title="Salesmen" /><NotReady /></>;
  const month = periodAt("month");
  const isSales = (p: Person) => !!p.rule || SALES.test(p.role);
  const shown = people.filter((p) => filter === "all" || (filter === "sales" ? isSales(p) : !isSales(p)));
  const numbers = (id: string | null) => id ? scoreboard(calls.filter((c) => c.rep_id === id), meetings.filter((m) => m.rep_id === id), won, month.start) : null;
  const sales = people.filter(isSales);
  const tot = sales.reduce((a, p) => { const n = numbers(p.userId); return n ? { d: a.d + n.dials, b: a.b + n.booked, w: a.w + n.won } : a; }, { d: 0, b: 0, w: 0 });

  /** Salesman portal access: a seat by email; the salesman signs up with that email and lands in /rep. */
  const Portal = ({ p }: { p: Person }) => {
    if (seats === null) return <p className="pt-1 text-[11px] text-white/35">Salesman portal: being set up.</p>;
    const seat = seats.find((x) => p.email && x.email.toLowerCase() === p.email.toLowerCase());
    const give = async () => {
      if (!p.email) return toast.error("Add an email for this person first");
      const { error } = await db.from("firm_reps").insert({ client_id: firm.id, email: p.email.trim(), full_name: p.name, role: p.role || "Sales rep" });
      if (error) return toast.error(error.message);
      toast.success(`${p.name} can now sign up with ${p.email}`); loadSeats();
    };
    const toggle = async () => { await db.from("firm_reps").update({ active: !seat.active, updated_at: new Date().toISOString() }).eq("id", seat.id); loadSeats(); };
    const how = `Sign up or sign in at ${window.location.origin}/auth with ${p.email}. You'll land in your salesman account for ${firm.business_name}.`;
    const status = !seat ? null : !seat.active ? { t: "Access off", c: "text-white/45" } : seat.user_id ? { t: "Active", c: "text-emerald-300" } : { t: "Invited · hasn't signed in", c: "text-amber-300" };
    return (
      <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
        <p className="flex items-center gap-2 text-[11px] font-semibold text-white/70"><KeyRound className="h-3.5 w-3.5" /> Salesman portal {status && <span className={status.c}>· {status.t}</span>}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {!seat ? <button onClick={give} className="rounded-md bg-[hsl(211,96%,55%)] px-2.5 py-1 text-[11px] font-semibold text-white">Give portal access</button> : (
            <>
              <button onClick={() => { navigator.clipboard?.writeText(how); toast.success("Sign-in instructions copied"); }} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white/80"><Copy className="h-3 w-3" /> Copy sign-in steps</button>
              <button onClick={toggle} className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white/80">{seat.active ? "Turn off" : "Turn on"}</button>
            </>
          )}
          {isAdmin && p.userId && <Link to={`/rep?preview=${firm.id}&as=${p.userId}`} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white/80"><Eye className="h-3 w-3" /> Preview their account</Link>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Salesmen" sub="Everyone on your team: role, license, pay, lead rules and this month's numbers.">
        <button onClick={() => setAdding({ name: "", email: "", portal: true })} className="rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-xs font-semibold text-white">+ Add salesman</button>
      </PageHeader>
      {adding && (
        <div className="rounded-2xl border border-white/10 bg-[hsla(222,44%,7%,.9)] p-4 backdrop-blur-xl">
          <p className="mb-2 text-sm font-semibold text-white">Add a salesman</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] text-white/50">Full name<input value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} className="mt-1 block w-52 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white" /></label>
            <label className="text-[11px] text-white/50">Work email<input type="email" value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} className="mt-1 block w-64 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white" /></label>
            <label className="flex items-center gap-1.5 pb-2 text-[12px] text-white/70"><input type="checkbox" checked={adding.portal} onChange={(e) => setAdding({ ...adding, portal: e.target.checked })} /> Give salesman portal access</label>
            <button onClick={async () => {
              const name = adding.name.trim(); const email = adding.email.trim().toLowerCase();
              if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast.error("Add a name and a valid email");
              if ((rules || []).some((r) => (r.rep_email || "").toLowerCase() === email)) return toast.error("That email is already on the team");
              const { error } = await db.from("firm_lead_rules").insert({ client_id: firm.id, rep_name: name, rep_email: email, active: true, daily_dials: 60, weekly_meetings: 5, pull_size: 100 });
              if (error) return toast.error(error.message);
              if (adding.portal && seats !== null) { const { error: se } = await db.from("firm_reps").insert({ client_id: firm.id, email, full_name: name, role: "Sales rep" }); if (se) toast.error(`Added, but portal access failed: ${se.message}`); }
              toast.success(`${name} added. Set their territory in Lead Organization.`); setAdding(null); setTick((t) => t + 1);
            }} className="mb-0.5 rounded-md bg-[hsl(152,62%,42%)] px-3 py-1.5 text-xs font-semibold text-white">Add</button>
            <button onClick={() => setAdding(null)} className="mb-0.5 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70">Cancel</button>
          </div>
          <p className="mt-2 text-[11px] text-white/40">Starts at 60 dials a day and 5 meetings a week; change it in Lead Organization.{seats === null ? " Portal access turns on once the salesman portal finishes setting up." : ""}</p>
        </div>
      )}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label="Team" value={people.length} hint={`${sales.length} in sales`} />
        <Stat label="Dials this month" value={tot.d.toLocaleString()} />
        <Stat label="Booked this month" value={tot.b} />
        <Stat label="Won this month" value={tot.w} />
      </div>
      <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
        {[{ k: "all", l: "Everyone" }, { k: "sales", l: "Sales" }, { k: "staff", l: "Staff" }].map((t) => (
          <button key={t.k} onClick={() => setFilter(t.k as any)} className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${filter === t.k ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
        ))}
      </div>

      {rules === null ? <p className="text-sm text-white/40">Loading…</p> : !shown.length ? (
        <div className="rounded-2xl border border-white/10 bg-[hsla(222,44%,7%,.88)] p-8 text-center backdrop-blur-xl">
          <Users className="mx-auto h-6 w-6 text-white/30" />
          <p className="mt-2 text-sm text-white/60">No one here yet. Add your team on the activation's Team & pay step, or set lead rules in Lead Organization.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const n = numbers(p.userId); const isOpen = open === p.key;
            return (
              <div key={p.key} className="rounded-2xl border border-white/10 bg-[hsla(222,44%,7%,.88)] p-4 backdrop-blur-xl">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, hsl(197 92% 68%), hsl(217 90% 58%))" }}>{(p.name || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{p.name}</p>
                    <p className="truncate text-[11px] text-white/50">{p.role || "—"}</p>
                  </div>
                  {isSales(p) && <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">Sales</span>}
                </div>
                {n && (
                  <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2 text-center">
                    {[{ l: "Dials", v: n.dials }, { l: "Booked", v: n.booked }, { l: "Held", v: n.held }, { l: "Won", v: n.won }].map((x) => <div key={x.l}><p className="text-base font-bold tabular-nums text-white">{x.v}</p><p className="text-[9px] uppercase tracking-wider text-white/40">{x.l}</p></div>)}
                  </div>
                )}
                <button onClick={() => setOpen(isOpen ? null : p.key)} className="mt-3 flex w-full items-center justify-between text-[11px] font-semibold text-white/55 hover:text-white">
                  {isOpen ? "Hide file" : "Open file"} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="mt-2 space-y-1.5 border-t border-white/[0.06] pt-2 text-[12px] text-white/70">
                    {p.email && <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-white/35" /> {p.email}</p>}
                    <p className="flex items-center gap-2"><BadgeCheck className="h-3.5 w-3.5 text-white/35" /> {p.license || "No license listed"}</p>
                    <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-white/35" /> {p.states || "No states listed"}</p>
                    {p.pay && <p className="flex items-center gap-2"><Wallet className="h-3.5 w-3.5 text-white/35" /> {p.pay}</p>}
                    {p.rule ? (
                      <p className="flex items-start gap-2"><Target className="mt-0.5 h-3.5 w-3.5 text-white/35" /> <span>{(p.rule.sources || []).join(", ") || "No sources"} · {(p.rule.cities || []).slice(0, 4).join(", ") || "any city"}{p.rule.daily_dials ? ` · ${p.rule.daily_dials} dials/day` : ""}{p.rule.weekly_meetings ? ` · ${p.rule.weekly_meetings} meetings/wk` : ""}</span></p>
                    ) : isSales(p) ? <Link to="/firm/lead-organization" className="block text-[hsl(197,100%,68%)] hover:underline">Set lead rules</Link> : null}
                    {p.notes && <p className="text-white/50">{p.notes}</p>}
                    {n && <p className="text-white/45">Show rate {n.showRate ?? "—"}% · close rate {n.closeRate ?? "—"}% this month</p>}
                    {isSales(p) && <Portal p={p} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
