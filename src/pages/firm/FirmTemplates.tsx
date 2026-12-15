import { useEffect, useState } from "react";
import { ArrowUp, ArrowDown, Trash2, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, inputCls } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { TEMPLATE_KINDS, defaultTemplate, type TemplateKind } from "@/lib/firmWorkspace";
import { FIRM_TYPES } from "@/lib/subAccountPlan";

export default function FirmTemplates() {
  const { firm } = useFirm();
  const [kind, setKind] = useState<TemplateKind>("pipeline_stages");
  const typeLabel = FIRM_TYPES.find((t) => t.k === firm.firm_type)?.l || "firm";
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Templates" sub={`Starts from the ${typeLabel} template. Change anything to fit how your firm works.`} />
      <div className="mb-4 flex flex-wrap gap-2">
        {TEMPLATE_KINDS.map((t) => (
          <button key={t.k} onClick={() => setKind(t.k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${kind === t.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/60 hover:text-white"}`}>{t.l}</button>
        ))}
      </div>
      <Editor key={kind} kind={kind} />
    </div>
  );
}

function Editor({ kind }: { kind: TemplateKind }) {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const t = useFirmTemplate(firm.id, firm.firm_type, kind);
  const [list, setList] = useState<string[]>(t.items);
  const [add, setAdd] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => setList(t.items), [t.items]);
  const meta = TEMPLATE_KINDS.find((x) => x.k === kind)!;
  const long = kind === "scripts" || kind === "booking_questions";
  const move = (i: number, d: number) => { const n = [...list]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setList(n); };
  const save = async (items = list) => {
    setSaving(true);
    const { error } = await db.from("firm_templates").upsert({ client_id: firm.id, kind, content: items.filter((x) => x.trim()), updated_by: user?.id, updated_at: new Date().toISOString() }, { onConflict: "client_id,kind" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Saved"); t.reload();
  };
  const dirty = JSON.stringify(list) !== JSON.stringify(t.items);

  return (
    <div className={`${card} p-5`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div><p className="text-sm font-bold text-white">{meta.l}</p><p className="text-xs text-white/45">{meta.hint}</p></div>
        <span className={`text-[10px] rounded-full px-2 py-0.5 ${t.saved ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/50"}`}>{t.saved ? "Customized" : "Default"}</span>
      </div>
      <div className="space-y-2">
        {list.map((x, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-2 w-5 text-right text-[11px] text-white/35">{i + 1}</span>
            {long ? (
              <textarea value={x} rows={2} onChange={(e) => setList(list.map((y, j) => (j === i ? e.target.value : y)))} className={`flex-1 rounded-md border px-3 py-2 text-sm ${inputCls}`} />
            ) : (
              <Input value={x} onChange={(e) => setList(list.map((y, j) => (j === i ? e.target.value : y)))} className={`flex-1 ${inputCls}`} />
            )}
            <div className="flex gap-1 pt-2">
              <button onClick={() => move(i, -1)} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
              <button onClick={() => move(i, 1)} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
              <button onClick={() => setList(list.filter((_, j) => j !== i))} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add one" className={inputCls}
          onKeyDown={(e) => { if (e.key === "Enter" && add.trim()) { setList([...list, add.trim()]); setAdd(""); } }} />
        <Button variant="outline" className="border-white/15 bg-transparent text-white" disabled={!add.trim()} onClick={() => { setList([...list, add.trim()]); setAdd(""); }}><Plus className="h-4 w-4" /></Button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => save()} disabled={saving || !dirty || !list.some((x) => x.trim())} className="bg-[hsl(211,96%,55%)]">{saving ? "Saving…" : "Save"}</Button>
        <Button variant="ghost" className="text-white/50" onClick={() => setList(defaultTemplate(firm.firm_type, kind))}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset to default</Button>
      </div>
      {kind === "pipeline_stages" && <p className="mt-3 text-[11px] text-white/35">The last stage marks a prospect as won and makes them a client.</p>}
    </div>
  );
}
