import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, CheckCircle2, XCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, inputCls, NotReady, Empty } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";

interface Mtg { id: string; household_id: string | null; rep_id: string | null; kind: string; starts_at: string; outcome: string | null; next_stage: string | null; objections: string[]; notes: string | null }
const OUT = [{ k: "attended", l: "Attended", icon: CheckCircle2, c: "bg-emerald-600" }, { k: "no_show", l: "No-show", icon: XCircle, c: "bg-rose-700" }, { k: "rescheduled", l: "Rescheduled", icon: RotateCcw, c: "bg-amber-600" }, { k: "cancelled", l: "Cancelled", icon: XCircle, c: "bg-white/15" }];

export default function FirmMeetings() {
  const { firm } = useFirm();
  const [rows, setRows] = useState<Mtg[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"open" | "vault">("open");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ outcome: string; next_stage: string; objections: string[]; notes: string; resched: string }>({ outcome: "", next_stage: "", objections: [], notes: "", resched: "" });
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const objections = useFirmTemplate(firm.id, firm.firm_type, "objections").items;

  const load = useCallback(async () => {
    const { data, error } = await db.from("firm_meetings").select("*").eq("client_id", firm.id).order("starts_at", { ascending: false }).limit(1000);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    setRows(data || []);
    const ids = [...new Set((data || []).map((m: Mtg) => m.household_id).filter(Boolean))];
    if (ids.length) { const { data: hh } = await db.from("firm_households").select("id, name").in("id", ids); setNames(Object.fromEntries((hh || []).map((h: any) => [h.id, h.name]))); }
  }, [firm.id]);
  useEffect(() => { load(); }, [load]);

  const now = Date.now();
  const needs = useMemo(() => (rows || []).filter((m) => !m.outcome && new Date(m.starts_at).getTime() < now), [rows, now]);
  const upcoming = useMemo(() => (rows || []).filter((m) => !m.outcome && new Date(m.starts_at).getTime() >= now).reverse(), [rows, now]);
  const vault = useMemo(() => (rows || []).filter((m) => m.outcome).filter((m) => !q || `${names[m.household_id || ""] || ""} ${m.kind} ${m.outcome}`.toLowerCase().includes(q.toLowerCase())), [rows, q, names]);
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
    const lines = [["Date", "Client", "Meeting", "Outcome", "Next stage", "Objections", "Notes"], ...vault.map((m) => [m.starts_at.slice(0, 16).replace("T", " "), names[m.household_id || ""] || "", m.kind, m.outcome || "", m.next_stage || "", m.objections.join("; "), (m.notes || "").replace(/\n/g, " ")])];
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
      <PageHeader title="Meeting Vault" sub="Log every meeting's outcome so the pipeline and scoreboard stay right." />
      <div className="mb-4 flex gap-2">
        {[{ k: "open", l: `To do (${needs.length + upcoming.length})` }, { k: "vault", l: "Meeting Vault" }].map((t) => <button key={t.k} onClick={() => setTab(t.k as any)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${tab === t.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55"}`}>{t.l}</button>)}
      </div>
      {rows === null ? <p className="text-sm text-white/40">Loading…</p> : tab === "open" ? (
        <div className="space-y-4">
          <div className={`${card} p-4`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">Needs an outcome ({needs.length})</p>
            {needs.length ? <div className="space-y-2">{needs.map((m) => <Row key={m.id} m={m} />)}</div> : <p className="text-sm text-white/45">All caught up.</p>}</div>
          <div className={`${card} p-4`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Upcoming ({upcoming.length})</p>
            {upcoming.length ? <div className="space-y-2">{upcoming.map((m) => <Row key={m.id} m={m} />)}</div> : <p className="text-sm text-white/45">Nothing booked. Book from the Dialer.</p>}</div>
        </div>
      ) : vault.length === 0 && !q ? <Empty title="No finished meetings yet" body="Every meeting with an outcome is kept here." /> : (
        <div className={`${card} p-4`}>
          <div className="mb-3 flex gap-2"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={inputCls} /><Button variant="outline" className="border-white/15 bg-transparent text-white" onClick={csv}><Download className="h-4 w-4 mr-1" /> CSV</Button></div>
          <div className="space-y-2">{vault.map((m) => <Row key={m.id} m={m} />)}</div>
        </div>
      )}
    </div>
  );
}
