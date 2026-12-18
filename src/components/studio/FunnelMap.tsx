// Growth Studio → funnel map (Dec 17 2026): each funnel as its steps left to right (ad → landing page → form →
// booked → showed → won), with this month's count at each step and the conversion between steps, the biggest drop
// flagged. A funnel is a svc_records row (kind "funnel"); its steps live in data.steps.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { funnelRates } from "@/lib/studio";
import { deleteRecord, listRecords, saveRecord, type Rec } from "@/lib/studioData";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const input = "w-full rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white outline-none focus:border-white/30";
interface Step { name: string; tool: string; count: number | null }
const DEFAULT: Step[] = [
  { name: "Ad or post", tool: "Meta / Google", count: null }, { name: "Landing page", tool: "", count: null }, { name: "Form filled", tool: "", count: null },
  { name: "Meeting booked", tool: "Calendar", count: null }, { name: "Showed up", tool: "", count: null }, { name: "Became a client", tool: "CRM", count: null },
];

export default function FunnelMap({ clientId, module, access, hue }: { clientId: string; module: string; access: StudioAccess; hue: number }) {
  const [rows, setRows] = useState<Rec[] | null>(null);
  const load = useCallback(async () => { try { setRows(await listRecords(clientId, module, "funnel")); } catch (e: any) { toast.error(e?.message || "Couldn't load"); setRows([]); } }, [clientId, module]);
  useEffect(() => { setRows(null); load(); }, [load]);
  const [name, setName] = useState<string | null>(null);
  const add = async () => {
    if (!name?.trim()) return;
    try { await saveRecord(null, { client_id: clientId, module, kind: "funnel", title: name.trim(), status: "active", data: { steps: DEFAULT } }); setName(null); load(); } catch (e: any) { toast.error(e?.message || "Couldn't add"); }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="text-sm font-bold text-white">Funnels <span className="font-normal text-white/45">{rows?.length ?? ""}</span></p>
        {access.canEdit && (name === null
          ? <button onClick={() => setName("Booked meetings funnel")} className="ml-auto flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: `hsla(${hue},90%,62%,.3)` }}><Plus className="h-3.5 w-3.5" />New funnel</button>
          : <div className="ml-auto flex items-center gap-2"><input autoFocus className={input + " w-56"} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
              <button onClick={add} className="rounded-md px-2.5 py-1 text-xs font-semibold text-white" style={{ background: `hsla(${hue},90%,62%,.4)` }}>Create</button><button onClick={() => setName(null)} className="text-xs text-white/50">Cancel</button></div>)}
      </div>
      {rows === null ? <p className="text-sm text-white/45">Loading…</p> : rows.length === 0 ? <div className={`${card} p-5`}><ExampleRows note={`No funnel mapped yet.${access.canEdit ? ' Press "New funnel" to start from the standard six steps.' : ""} A funnel looks like this:`} rows={[{ primary: "Retirement review offer", secondary: "Ad → landing page → form → follow-up → booking → meeting", meta: "6 steps" }]} /></div>
        : rows.map((r) => <FunnelCard key={r.id} r={r} access={access} hue={hue} onChanged={load} />)}
    </div>
  );
}

function FunnelCard({ r, access, hue, onChanged }: { r: Rec; access: StudioAccess; hue: number; onChanged: () => void }) {
  const [steps, setSteps] = useState<Step[]>(r.data.steps || DEFAULT);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setSteps(r.data.steps || DEFAULT); setDirty(false); }, [r]);
  const counts = steps.map((s) => Number(s.count) || 0);
  const { step: rates, overall } = funnelRates(counts);
  const worst = rates.reduce<number | null>((w, v, i) => (v != null && (w == null || v < (rates[w] ?? 101)) ? i : w), null);
  const upd = (i: number, p: Partial<Step>) => { setSteps((x) => x.map((s, j) => (j === i ? { ...s, ...p } : s))); setDirty(true); };
  const save = async () => { try { await saveRecord(r.id, { client_id: r.client_id, module: r.module, kind: "funnel", data: { ...r.data, steps } }); toast.success("Funnel saved"); setDirty(false); onChanged(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } };
  const max = Math.max(1, ...counts);
  return (
    <div className={`${card} p-4`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold text-white">{r.title}</p>
        {overall != null && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] text-emerald-200">{overall}% end to end</span>}
        {worst != null && counts[worst - 1] > 0 && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-200">Biggest drop: {steps[worst - 1].name} → {steps[worst].name} ({rates[worst]}%)</span>}
        <div className="ml-auto flex gap-2">
          {access.canEdit && <button onClick={() => { setSteps([...steps, { name: "New step", tool: "", count: null }]); setDirty(true); }} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75"><Plus className="h-3 w-3" />Step</button>}
          {access.canEdit && dirty && <button onClick={save} className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"><Save className="h-3 w-3" />Save</button>}
          {access.isStaff && <button onClick={async () => { if (window.confirm(`Delete ${r.title}?`)) { await deleteRecord(r.id); onChanged(); } }} aria-label="Delete funnel" className="rounded-md p-1 text-white/35 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>}
        </div>
      </div>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
        {steps.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-2 lg:flex-row lg:flex-1">
            {i > 0 && <div className={`flex shrink-0 flex-col items-center text-[11px] ${i === worst ? "text-amber-300" : "text-white/50"}`}>
              <ArrowRight className="hidden h-4 w-4 lg:block" /><ArrowDown className="h-4 w-4 lg:hidden" />{rates[i] != null ? `${rates[i]}%` : ""}</div>}
            <div className="w-full flex-1 rounded-xl border border-white/10 bg-black/25 p-2.5" style={{ borderColor: i === worst ? "rgba(251,191,36,.45)" : undefined }}>
              <input className={input + " font-semibold"} value={s.name} disabled={!access.canEdit} onChange={(e) => upd(i, { name: e.target.value })} />
              <input className={input + " mt-1"} placeholder="Tool" value={s.tool} disabled={!access.canEdit} onChange={(e) => upd(i, { tool: e.target.value })} />
              <input type="number" className={input + " mt-1"} placeholder="Count this month" value={s.count ?? ""} disabled={!access.canEdit} onChange={(e) => upd(i, { count: e.target.value === "" ? null : Number(e.target.value) })} />
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${(counts[i] / max) * 100}%`, background: `hsla(${hue},90%,62%,.85)` }} /></div>
              {access.canEdit && steps.length > 2 && <button onClick={() => { setSteps(steps.filter((_, j) => j !== i)); setDirty(true); }} className="mt-1 text-[10px] text-white/35 hover:text-red-300">Remove</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
