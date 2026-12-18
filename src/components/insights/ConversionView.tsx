import { useEffect, useMemo, useState } from "react";
import { Loader2, Settings2, Trophy, Users, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { comparePeriod } from "@/lib/periods";
import type { PickerState } from "@/components/insights/PeriodPicker";
import { getAccountScope } from "@/lib/accountScope";
import {
  CATEGORY_LABEL, CHANNEL_LABEL, cohortOf, conversion, leadPaths, loadConversionData,
  type Category, type Conversion, type LeadPath, type Rate,
} from "@/lib/conversion";

/**
 * Statistics → Close Rates → Conversion (Dec 18 2026, Niko): every stage and outcome of cold outreach, simplified into
 * Cold → Warm → Hot → Won, for the company, a team (groups of salesmen set up here) or one salesman. Rules:
 * src/lib/conversion.ts. Teams: nl_sales_teams + nl_sales_team_members (client_id = the firm in a sub-account, null for NewLight).
 */
const db = supabase as any;
const pc = (r: Rate) => (r.pct == null ? "—" : `${Math.round(r.pct * 1000) / 10}%`);
const CAT: Record<Category, { c: string; bg: string }> = {
  cold: { c: "hsl(214,85%,68%)", bg: "hsla(214,85%,60%,.16)" },
  warm: { c: "hsl(42,95%,60%)", bg: "hsla(42,95%,55%,.14)" },
  hot: { c: "hsl(12,92%,65%)", bg: "hsla(12,92%,60%,.14)" },
  won: { c: "hsl(152,62%,52%)", bg: "hsla(152,62%,50%,.14)" },
};
interface Team { id: string; name: string; members: string[] }
type Scope = { kind: "company" } | { kind: "team"; id: string } | { kind: "rep"; id: string };
type Tab = "salesmen" | "teams" | "channels" | "outcomes" | "meetings";

function Delta({ now, before }: { now: Rate; before?: Rate }) {
  if (!before || now.pct == null || before.pct == null) return null;
  const d = Math.round((now.pct - before.pct) * 1000) / 10;
  if (d === 0) return <span className="text-white/40"> · no change</span>;
  return <span className={d > 0 ? "text-emerald-300" : "text-red-300"}> · {d > 0 ? "+" : ""}{d} pts</span>;
}

export function ConversionView({ pick, reps, onRep }: { pick: PickerState; reps: { id: string; name: string }[]; onRep?: (id: string) => void }) {
  const [paths, setPaths] = useState<LeadPath[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [teamsReady, setTeamsReady] = useState(true);
  const [scope, setScope] = useState<Scope>(() => (pick.rep && pick.rep !== "all" ? { kind: "rep", id: pick.rep } : { kind: "company" }));
  const [tab, setTab] = useState<Tab>("salesmen");
  const [manage, setManage] = useState(false);
  const firmId = getAccountScope()?.clientId || null;

  useEffect(() => { loadConversionData().then((d) => setPaths(leadPaths(d))).catch(() => setFailed(true)); }, []);
  const loadTeams = async () => {
    let q = db.from("nl_sales_teams").select("id, name, nl_sales_team_members(user_id)").order("name");
    q = firmId ? q : q.is("client_id", null);
    const { data, error } = await q;
    if (error) { setTeamsReady(false); setTeams([]); return; }
    setTeams(((data || []) as any[]).map((t) => ({ id: t.id, name: t.name, members: (t.nl_sales_team_members || []).map((m: any) => m.user_id) })));
  };
  useEffect(() => { loadTeams(); }, []);
  useEffect(() => { if (pick.rep && pick.rep !== "all") setScope({ kind: "rep", id: pick.rep }); }, [pick.rep]);

  const iso = (d: Date) => d.toISOString();
  const all = pick.period.grain === "all";
  const win: [string | null, string | null] = all ? [null, null] : [iso(pick.period.start), iso(pick.period.end)];
  const cmpP = comparePeriod(pick.period, pick.compare);
  const usersOf = (s: Scope): Set<string> | null => s.kind === "company" ? null : s.kind === "rep" ? new Set([s.id]) : new Set(teams?.find((t) => t.id === s.id)?.members || []);

  const v = useMemo(() => {
    if (!paths) return null;
    const users = usersOf(scope);
    const now = conversion(cohortOf(paths, win[0], win[1], users));
    const before = cmpP ? conversion(cohortOf(paths, iso(cmpP.start), iso(cmpP.end), users)) : null;
    const rows = (list: { id: string; name: string; users: Set<string> }[]) => list.map((x) => ({ ...x, c: conversion(cohortOf(paths, win[0], win[1], x.users)) })).filter((x) => x.c.cohort > 0);
    return {
      now, before,
      salesmen: rows(reps.map((r) => ({ id: r.id, name: r.name, users: new Set([r.id]) }))),
      teamRows: rows((teams || []).map((t) => ({ id: t.id, name: t.name, users: new Set(t.members) }))),
    };
  }, [paths, scope, win[0], win[1], cmpP?.start.getTime(), reps, teams]);

  if (failed) return <p className="text-sm text-red-300">Couldn't load conversion data.</p>;
  if (!v) return <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>;
  const { now, before } = v;
  const scopeName = scope.kind === "company" ? "Whole company" : scope.kind === "rep" ? reps.find((r) => r.id === scope.id)?.name || "Salesman" : teams?.find((t) => t.id === scope.id)?.name || "Team";
  const cards: { k: Category | "close" | "overall"; l: string; sub: string; r: Rate; b?: Rate }[] = [
    { k: "cold", l: "Cold → Warm", sub: "touched → meeting booked", r: now.headline.coldToWarm, b: before?.headline.coldToWarm },
    { k: "warm", l: "Warm → Hot", sub: "meeting 1 → a 2nd meeting", r: now.headline.warmToHot, b: before?.headline.warmToHot },
    { k: "hot", l: "Hot → Won", sub: "2nd meeting → paid + signed", r: now.headline.hotToWon, b: before?.headline.hotToWon },
    { k: "close", l: "Close rate", sub: "first meeting booked → won", r: now.headline.closeRate, b: before?.headline.closeRate },
    { k: "overall", l: "Touched → Won", sub: "first touch to client", r: now.headline.overall, b: before?.headline.overall },
  ];
  const maxCount = Math.max(1, now.cohort);

  return (
    <div className="space-y-4">
      {/* who */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">Looking at</span>
        <button type="button" onClick={() => { setScope({ kind: "company" }); onRep?.("all"); }} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${scope.kind === "company" ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>Company</button>
        <select value={scope.kind === "team" ? scope.id : ""} onChange={(e) => e.target.value && setScope({ kind: "team", id: e.target.value })} aria-label="Team"
          className={`rounded-lg border px-2 py-1.5 text-xs ${scope.kind === "team" ? "border-sky-300/50 bg-sky-400/15 text-white" : "border-white/10 bg-[#0b1220] text-white/70"}`}>
          <option value="">{teams?.length ? "A team…" : "No teams yet"}</option>
          {(teams || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.members.length})</option>)}
        </select>
        <select value={scope.kind === "rep" ? scope.id : ""} onChange={(e) => { if (e.target.value) { setScope({ kind: "rep", id: e.target.value }); onRep?.(e.target.value); } }} aria-label="Salesman"
          className={`rounded-lg border px-2 py-1.5 text-xs ${scope.kind === "rep" ? "border-sky-300/50 bg-sky-400/15 text-white" : "border-white/10 bg-[#0b1220] text-white/70"}`}>
          <option value="">A salesman…</option>
          {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button type="button" onClick={() => setManage(true)} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/70 hover:text-white"><Settings2 className="h-3.5 w-3.5" />Teams</button>
      </div>

      <p className="text-xs text-white/50"><b className="text-white/80">{scopeName}</b> · {now.cohort} lead{now.cohort === 1 ? "" : "s"} first touched {all ? "ever" : `in ${pick.period.label}`}. Everything after the first touch counts whenever it happened.</p>

      {/* categories */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((x) => {
          const tone = x.k === "close" || x.k === "overall" ? CAT.won : CAT[x.k];
          return (
            <div key={x.k} className="rounded-2xl border border-white/10 p-4" style={{ background: tone.bg }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tone.c }}>{x.l}</p>
              <p className="mt-1 text-3xl font-extrabold text-white tabular-nums">{pc(x.r)}</p>
              <p className="mt-0.5 text-[11px] text-white/55">{x.r.num} of {x.r.den} · {x.sub}{cmpP && <Delta now={x.r} before={x.b} />}</p>
            </div>
          );
        })}
      </div>

      {/* the whole path */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-white/50">Every stage · step rate is from the stage above, the bar is from first touch</p>
        {now.cohort === 0 ? <p className="text-sm text-white/45">No leads were first touched in this period{scope.kind !== "company" ? " by this selection" : ""}.</p> : (
          <div className="space-y-1">
            {(["cold", "warm", "hot", "won"] as Category[]).map((cat) => {
              const steps = now.steps.filter((s) => s.category === cat);
              if (!steps.length) return null;
              return (
                <div key={cat} className="rounded-xl p-2" style={{ background: CAT[cat].bg }}>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: CAT[cat].c }}>{CATEGORY_LABEL[cat]}</p>
                  {steps.map((s) => {
                    const b = before?.steps.find((x) => x.key === s.key);
                    return (
                      <div key={s.key} className="flex items-center gap-3 py-1">
                        <span className="w-36 shrink-0 text-xs text-white/80 sm:w-44">{s.label}</span>
                        <div className="h-5 flex-1 overflow-hidden rounded bg-black/20"><div className="h-full rounded" style={{ width: `${(s.count / maxCount) * 100}%`, background: CAT[cat].c, opacity: 0.85 }} /></div>
                        <span className="w-12 text-right text-xs font-semibold tabular-nums text-white">{s.count}</span>
                        <span className="w-28 text-right text-[11px] tabular-nums text-white/70">{s.key === "touched" ? "" : `${pc(s.step)} step`}{b && s.key !== "touched" && <Delta now={s.step} before={b.step} />}</span>
                        <span className="hidden w-16 text-right text-[11px] tabular-nums text-white/45 sm:block">{pc(s.fromStart)}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* breakdowns */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="mb-3 flex flex-wrap gap-1">
          {([["salesmen", "By salesman"], ["teams", "By team"], ["channels", "By channel"], ["outcomes", "By call outcome"], ["meetings", "By meeting number"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === k ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{l}</button>
          ))}
        </div>
        {tab === "salesmen" && <PeopleTable rows={v.salesmen} empty="No salesman touched a lead in this period." />}
        {tab === "teams" && (teams?.length ? <PeopleTable rows={v.teamRows} empty="No team's salesmen touched a lead in this period." /> : <p className="text-sm text-white/50">No teams yet. Press <b>Teams</b> above to group salesmen{!teamsReady ? " (teams are being set up)" : ""}.</p>)}
        {tab === "channels" && (
          <Table head={["Channel", "Leads touched", "Reached", "Booked a meeting", "Won"]}
            rows={now.channels.map((c) => [CHANNEL_LABEL[c.channel], c.touched, pc(c.reached), pc(c.booked), pc(c.won)])} />
        )}
        {tab === "outcomes" && (now.outcomes.length ? (
          <Table head={["Call outcome (ever logged on the lead)", "Leads", "Went on to book", "Went on to win"]}
            rows={now.outcomes.map((o) => [o.outcome, o.leads, pc(o.booked), pc(o.won)])} />
        ) : <p className="text-sm text-white/50">No call outcomes logged for these leads yet.</p>)}
        {tab === "meetings" && (now.meetings.some((m) => m.booked) ? (
          <Table head={["Meeting", "Leads with it", "Held", "Show-up", "Went to another meeting", "Closed after this one"]}
            rows={now.meetings.map((m) => [`Meeting ${m.n}`, m.booked, m.held, pc(m.showUp), pc(m.advanced), pc(m.closedHere)])} />
        ) : <p className="text-sm text-white/50">No meetings booked for these leads yet. Meetings are numbered 1, 2, 3 … in date order, as many as a lead has.</p>)}
      </div>

      {manage && <TeamsDialog teams={teams || []} reps={reps} firmId={firmId} ready={teamsReady} onClose={() => setManage(false)} onChanged={loadTeams} />}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45">{head.map((h) => <th key={h} className="py-1.5 pr-3 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-white/[0.06]">{r.map((c, j) => <td key={j} className={`py-1.5 pr-3 tabular-nums ${j ? "text-white/80" : "text-white"}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Salesmen or teams side by side; the best rate in each column is marked (needs at least 5 to divide by). */
function PeopleTable({ rows, empty }: { rows: { id: string; name: string; c: Conversion }[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-white/50">{empty}</p>;
  const cols: { l: string; get: (c: Conversion) => Rate }[] = [
    { l: "Reached", get: (c) => c.steps.find((s) => s.key === "reached")!.fromStart },
    { l: "Interested", get: (c) => c.steps.find((s) => s.key === "interested")!.fromStart },
    { l: "Booked", get: (c) => c.headline.coldToWarm },
    { l: "Show-up (M1)", get: (c) => c.meetings[0]?.showUp ?? { num: 0, den: 0, pct: null } },
    { l: "2nd meeting", get: (c) => c.headline.warmToHot },
    { l: "Close rate", get: (c) => c.headline.closeRate },
    { l: "Touched → Won", get: (c) => c.headline.overall },
  ];
  const best = cols.map((col) => { const xs = rows.map((r) => col.get(r.c)).filter((x) => x.den >= 5 && x.pct != null); return xs.length > 1 ? Math.max(...xs.map((x) => x.pct!)) : null; });
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45"><th className="py-1.5 pr-3 font-semibold">Name</th><th className="py-1.5 pr-3 font-semibold">Leads touched</th>{cols.map((c) => <th key={c.l} className="py-1.5 pr-3 font-semibold">{c.l}</th>)}<th className="py-1.5 pr-3 font-semibold">Won</th></tr></thead>
        <tbody>
          {rows.sort((a, b) => b.c.cohort - a.c.cohort).map((r) => (
            <tr key={r.id} className="border-t border-white/[0.06]">
              <td className="py-1.5 pr-3 text-white">{r.name}</td><td className="py-1.5 pr-3 tabular-nums text-white/80">{r.c.cohort}</td>
              {cols.map((col, i) => { const x = col.get(r.c); const top = best[i] != null && x.den >= 5 && x.pct === best[i];
                return <td key={col.l} className={`py-1.5 pr-3 tabular-nums ${top ? "font-semibold text-emerald-300" : "text-white/80"}`}>{pc(x)}{top && <Trophy className="ml-1 inline h-3 w-3" />}</td>; })}
              <td className="py-1.5 pr-3 tabular-nums text-white/80">{r.c.steps.find((s) => s.key === "won")!.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-white/40">Rates are of each one's own leads touched. A trophy marks the best in a column (at least 5 leads to compare).</p>
    </div>
  );
}

function TeamsDialog({ teams, reps, firmId, ready, onClose, onChanged }: { teams: Team[]; reps: { id: string; name: string }[]; firmId: string | null; ready: boolean; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState("");
  const add = async () => {
    if (!name.trim()) return;
    const { error } = await db.from("nl_sales_teams").insert({ name: name.trim(), client_id: firmId });
    if (error) return toast.error(error.message);
    setName(""); onChanged();
  };
  const toggle = async (t: Team, uid: string) => {
    const on = t.members.includes(uid);
    const { error } = on
      ? await db.from("nl_sales_team_members").delete().eq("team_id", t.id).eq("user_id", uid)
      : await db.from("nl_sales_team_members").insert({ team_id: t.id, user_id: uid, client_id: firmId });
    if (error) return toast.error(error.message);
    onChanged();
  };
  const remove = async (t: Team) => {
    if (!window.confirm(`Delete the team "${t.name}"? The salesmen and their numbers stay; only the grouping goes.`)) return;
    const { error } = await db.from("nl_sales_teams").delete().eq("id", t.id);
    if (error) return toast.error(error.message);
    onChanged();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 p-5" style={{ background: "hsl(218,42%,10%)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2"><Users className="h-4 w-4 text-sky-300" /><p className="flex-1 font-semibold text-white">Teams</p><button type="button" onClick={onClose} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button></div>
        {!ready ? <p className="text-sm text-amber-200">Teams aren't switched on in the database yet. They will be shortly.</p> : <>
          <p className="mb-3 text-xs text-white/55">Group salesmen any way you like (a manager's group, a city, new hires). A salesman can be on more than one team.</p>
          <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mb-4 flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New team name" className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm text-white outline-none" />
            <button type="submit" disabled={!name.trim()} className="rounded-lg bg-[hsl(211,96%,55%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Add team</button>
          </form>
          {teams.length === 0 && <p className="text-sm text-white/45">No teams yet.</p>}
          {teams.map((t) => (
            <div key={t.id} className="mb-3 rounded-xl border border-white/10 p-3">
              <div className="mb-2 flex items-center gap-2"><p className="flex-1 font-semibold text-white">{t.name}</p><button type="button" onClick={() => remove(t)} className="text-[11px] text-white/45 hover:text-red-300">Delete</button></div>
              <div className="flex flex-wrap gap-1.5">
                {reps.map((r) => { const on = t.members.includes(r.id); return (
                  <button key={r.id} type="button" onClick={() => toggle(t, r.id)} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-sky-300/60 bg-sky-400/15 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{on ? "✓ " : ""}{r.name}</button>
                ); })}
              </div>
            </div>
          ))}
        </>}
      </div>
    </div>
  );
}
