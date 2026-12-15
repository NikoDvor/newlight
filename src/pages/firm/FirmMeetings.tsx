import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, CheckCircle2, XCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { useActingUser } from "@/pages/rep/repContext";
import { PageHeader, card, db, inputCls, NotReady, Empty } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";

interface Mtg { id: string; household_id: string | null; rep_id: string | null; kind: string; starts_at: string; outcome: string | null; next_stage: string | null; objections: string[]; notes: string | null }
const OUT = [{ k: "attended", l: "Attended", icon: CheckCircle2, c: "bg-emerald-600" }, { k: "no_show", l: "No-show", icon: XCircle, c: "bg-rose-700" }, { k: "rescheduled", l: "Rescheduled", icon: RotateCcw, c: "bg-amber-600" }, { k: "cancelled", l: "Cancelled", icon: XCircle, c: "bg-white/15" }];

export default function FirmMeetings() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const [rows, setRows] = useState<Mtg[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"open" | "vault">("open");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ rep: "", kind: "", outcome: "", from: "", to: "" });
  const [reps, setReps] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ outcome: string; next_stage: string; objections: string[]; notes: string; resched: string }>({ outcome: "", next_stage: "", objections: [], notes: "", resched: "" });
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const objections = useFirmTemplate(firm.id, firm.firm_type, "objections").items;

  const load = useCallback(async () => {
    let qm = db.from("firm_meetings").select("*").eq("client_id", firm.id);
    if (acting.rep) qm = qm.eq("rep_id", acting.id); // a salesman sees only their own meetings
    const { data, error } = await qm.order("starts_at", { ascending: false }).limit(1000);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    setRows(data || []);
    const ids = [...new Set((data || []).map((m: Mtg) => m.household_id).filter(Boolean))];
    if (ids.length) { const { data: hh } = await db.from("firm_households").select("id, name").in("id", ids); setNames(Object.fromEntries((hh || []).map((h: any) => [h.id, h.name]))); }
    const { data: lr } = await db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id);
    setReps(Object.fromEntries((lr || []).filter((r: any) => r.rep_user_id).map((r: any) => [r.rep_user_id, r.rep_name])));
  }, [firm.id, acting.id, acting.rep]);
  useEffect(() => { load(); }, [load]);

  const now = Date.now();
  const needs = useMemo(() => (rows || []).filter((m) => !m.outcome && new Date(m.starts_at).getTime() < now), [rows, now]);
  const upcoming = useMemo(() => (rows || []).filter((m) => !m.outcome && new Date(m.starts_at).getTime() >= now).reverse(), [rows, now]);
  const won = stages[stages.length - 1];
  const vault = useMemo(() => (rows || []).filter((m) => m.outcome)
    .filter((m) => !q || `${names[m.household_id || ""] || ""} ${m.kind} ${m.outcome} ${m.notes || ""} ${(m.objections || []).join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    .filter((m) => (!f.rep || m.rep_id === f.rep) && (!f.kind || m.kind === f.kind) && (!f.from || m.starts_at.slice(0, 10) >= f.from) && (!f.to || m.starts_at.slice(0, 10) <= f.to))
    .filter((m) => !f.outcome || (f.outcome === "won" ? m.outcome === "attended" && m.next_stage === won : m.outcome === f.outcome)), [rows, q, names, f, won]);
  const kinds = useMemo(() => [...new Set((rows || []).map((m) => m.kind))], [rows]);
  if (missing) return <><PageHeader title="Meeting Vault" /><NotReady /></>;

  const save = async (m: Mtg) => {
    if (!draft.outcome) return toast.error("Pick an outcome");
    const { error } = await db.from("firm_meetings").update({ outcome: draft.outcome, next_stage: draft.next_stage || null, objections: draft.objections, notes: draft.notes || null, outcome_at: new Date().toISOString() }).eq("id", m.id);
    if (error) return toast.error(error.message);
    if (m.household_id && draft.outcome === "attended" && draft.next_stage) {
      const won = draft.next_stage === stages[stages.length - 1];
      await db.from("firm_households").update({ stage: draft.next_stage, ...(won ? { status: "client" } : {}), last_contact_at: new Date().toISOString() }).eq("id", m.household_id);
    }
    if (draft.outcome === "rescheduled" && draft.resched) await db.from("firm_meetings").insert({ client_id: firm.id, household_id: m.household_id, rep_id: m.rep_id, kind: m.kind, starts_at: new Date(draft.resched).toISOString() });
    toast.success("Outcome saved"); setOpen(null); load();
  };
  const csv = () => {
    const lines = [["Date", "Client", "Salesman", "Meeting", "Outcome", "Next stage", "Objections", "Notes"], ...vault.map((m) => [m.starts_at.slice(0, 16).replace("T", " "), names[m.household_id || ""] || "", reps[m.rep_id || ""] || "", m.kind, m.outcome || "", m.next_stage || "", m.objections.join("; "), (m.notes || "").replace(/\n/g, " ")])];
    const blob = new Blob([lines.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "meetings.csv"; a.click();
  };
  const Row = ({ m }: { m: Mtg }) => (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <button className="w-full text-left flex items-center justify-between gap-2" onClick={() => { setOpen(open === m.id ? null : m.id); setDraft({ outcome: "", next_stage: "", objections: [], notes: "", resched: "" }); }}>
        <div><p className="text-sm font-semibold text-white">{names[m.household_id || ""] || "—"}</p><p className="text-[11px] text-white/45">{m.kind} · {new Date(m.starts_at).toLocaleString()}</p></div>
        {m.outcome && <span className="text-[11px] text-white/60">{m.outcome.replace("_", "-")}{m.next_stage ? ` → ${m.next_stage}` : ""}</span>}
      </button>
      {open === m.id && !m.outcome && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">{OUT.map((o) => <button key={o.k} onClick={() => setDraft({ ...draft, outcome: o.k })} className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${draft.outcome === o.k ? o.c : "bg-white/[0.06]"}`}>{o.l}</button>)}</div>
          {draft.outcome === "attended" && (
            <select value={draft.next_stage} onChange={(e) => setDraft({ ...draft, next_stage: e.target.value })} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`}>
              <option value="" className="bg-[hsl(220,35%,12%)]">Move to stage…</option>{stages.map((s) => <option key={s} className="bg-[hsl(220,35%,12%)]">{s}</option>)}
            </select>
          )}
          {draft.outcome === "rescheduled" && <Input type="datetime-local" value={draft.resched} onChange={(e) => setDraft({ ...draft, resched: e.target.value })} className={inputCls} />}
          <div className="flex flex-wrap gap-1.5">{objections.map((o) => { const on = draft.objections.includes(o); return <button key={o} onClick={() => setDraft({ ...draft, objections: on ? draft.objections.filter((x) => x !== o) : [...draft.objections, o] })} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.18)] text-white" : "border-white/10 text-white/55"}`}>{o}</button>; })}</div>
          <textarea rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Notes" className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />
          <Button size="sm" onClick={() => save(m)} className="bg-[hsl(211,96%,55%)]">Save outcome</Button>
        </div>
      )}
      {open === m.id && m.notes && <p className="mt-2 text-xs text-white/60">{m.notes}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title={acting.rep ? "My Meetings" : "Meeting Vault"} sub={acting.rep ? "Every meeting you've booked. Log each outcome the same day so your stats and the firm's pipeline stay right." : "Every meeting ever, with its outcome, objections and notes. Log outcomes here so the pipeline and statistics stay right."} />
      <div className="mb-4 flex gap-2">
        {[{ k: "open", l: `To do (${needs.length + upcoming.length})` }, { k: "vault", l: acting.rep ? "All my meetings" : "All meetings" }].map((t) => <button key={t.k} onClick={() => setTab(t.k as any)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${tab === t.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55"}`}>{t.l}</button>)}
      </div>
      {rows === null ? <p className="text-sm text-white/40">Loading…</p> : tab === "open" ? (
        <div className="space-y-4">
          <div className={`${card} p-4`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">Needs an outcome ({needs.length})</p>
            {needs.length ? <div className="space-y-2">{needs.map((m) => <Row key={m.id} m={m} />)}</div> : <p className="text-sm text-white/45">All caught up.</p>}</div>
          <div className={`${card} p-4`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Upcoming ({upcoming.length})</p>
            {upcoming.length ? <div className="space-y-2">{upcoming.map((m) => <Row key={m.id} m={m} />)}</div> : <p className="text-sm text-white/45">Nothing booked. Book from the Dialer.</p>}</div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
            {[{ l: "Meetings", v: vault.length, c: "hsl(197,92%,68%)" }, { l: "Held", v: vault.filter((m) => m.outcome === "attended").length, c: "hsl(12,92%,63%)" },
              { l: "Won", v: vault.filter((m) => m.outcome === "attended" && m.next_stage === won).length, c: "hsl(152,62%,50%)" },
              { l: "No-shows", v: vault.filter((m) => m.outcome === "no_show").length, c: "hsl(0,85%,66%)" }, { l: "Rescheduled", v: vault.filter((m) => m.outcome === "rescheduled").length, c: "hsl(38,95%,58%)" }].map((k) => (
              <div key={k.l} className={`${card} relative overflow-hidden p-4`}><div className="absolute inset-x-0 top-0 h-0.5" style={{ background: k.c }} /><p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: k.c }}>{k.l}</p><p className="mt-1 text-2xl font-bold tabular-nums text-white">{k.v}</p></div>
            ))}
          </div>
          <div className={`${card} p-4`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, notes, objection" className={`max-w-xs ${inputCls}`} />
              {[{ k: "rep", l: "All salesmen", opts: Object.entries(reps) }, { k: "kind", l: "All meeting types", opts: kinds.map((x) => [x, x]) }, { k: "outcome", l: "All outcomes", opts: [["won", "Won"], ...OUT.map((o) => [o.k, o.l])] }].map((s) => (
                <select key={s.k} value={(f as any)[s.k]} onChange={(e) => setF({ ...f, [s.k]: e.target.value })} className="rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white">
                  <option value="" className="bg-[hsl(220,35%,12%)]">{s.l}</option>{s.opts.map(([v, l]) => <option key={v} value={v} className="bg-[hsl(220,35%,12%)]">{l}</option>)}
                </select>
              ))}
              <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white" aria-label="From" />
              <input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white" aria-label="To" />
              <Button variant="outline" size="sm" className="ml-auto border-white/15 bg-transparent text-white" onClick={csv}><Download className="mr-1 h-3.5 w-3.5" /> CSV</Button>
            </div>
            <div className="space-y-2 md:hidden">
              {vault.slice(0, 150).map((m) => {
                const isWon = m.outcome === "attended" && m.next_stage === won;
                const c = isWon ? "hsl(152,62%,50%)" : m.outcome === "attended" ? "hsl(12,92%,63%)" : m.outcome === "no_show" ? "hsl(0,85%,66%)" : m.outcome === "rescheduled" ? "hsl(38,95%,58%)" : "hsla(0,0%,100%,.5)";
                return (
                  <div key={m.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
                    <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{names[m.household_id || ""] || "Prospect"}</span><span className="text-white/45">{m.kind} · {new Date(m.starts_at).toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" })}{reps[m.rep_id || ""] ? ` · ${reps[m.rep_id || ""]}` : ""}</span></span>
                      <span className="shrink-0 font-semibold" style={{ color: c }}>{isWon ? "Won" : OUT.find((o) => o.k === m.outcome)?.l || m.outcome}</span></div>
                    {!!(m.objections || []).length && <p className="mt-1 text-white/55">Objections: {(m.objections || []).join(", ")}</p>}
                    {m.notes && <p className="mt-1 text-white/60">{m.notes}</p>}
                  </div>
                );
              })}
              {!vault.length && <p className="py-4 text-center text-white/40">No meetings match.</p>}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40">{["Date", "Client", "Salesman", "Meeting", "Outcome", "Objections", "Notes"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
                <tbody>
                  {vault.slice(0, 300).map((m) => {
                    const isWon = m.outcome === "attended" && m.next_stage === won;
                    const c = isWon ? "hsl(152,62%,50%)" : m.outcome === "attended" ? "hsl(12,92%,63%)" : m.outcome === "no_show" ? "hsl(0,85%,66%)" : m.outcome === "rescheduled" ? "hsl(38,95%,58%)" : "hsla(0,0%,100%,.5)";
                    return (
                      <tr key={m.id} className="border-t border-white/[0.06] align-top hover:bg-white/[0.03]">
                        <td className="px-3 py-2 whitespace-nowrap text-white/70">{new Date(m.starts_at).toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" })}</td>
                        <td className="px-3 py-2 text-white">{names[m.household_id || ""] || "Prospect"}</td>
                        <td className="px-3 py-2 text-white/70">{reps[m.rep_id || ""] || "—"}</td>
                        <td className="px-3 py-2 text-white/70">{m.kind}</td>
                        <td className="px-3 py-2 whitespace-nowrap font-semibold" style={{ color: c }}>{isWon ? "Won" : OUT.find((o) => o.k === m.outcome)?.l || m.outcome}{m.next_stage && !isWon ? <span className="block text-[10px] font-normal text-white/45">→ {m.next_stage}</span> : null}</td>
                        <td className="px-3 py-2 text-white/60">{(m.objections || []).join(", ") || "—"}</td>
                        <td className="px-3 py-2 max-w-[260px] text-white/55">{m.notes || ""}</td>
                      </tr>
                    );
                  })}
                  {!vault.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-white/40">No meetings match.</td></tr>}
                </tbody>
              </table>
              {vault.length > 300 && <p className="pt-2 text-[11px] text-white/40">Showing 300 of {vault.length}. Narrow the filters or download the CSV.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
