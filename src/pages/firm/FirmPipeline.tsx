import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, card, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";

export default function FirmPipeline() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const { items: stages } = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages");
  if (d.missing) return <><PageHeader title="Pipeline" /><NotReady /></>;
  const prospects = d.households.filter((h) => h.status === "prospect");
  const stageOf = (s: string | null) => (s && stages.includes(s) ? s : stages[0]);
  const move = async (id: string, cur: string | null, dir: -1 | 1) => {
    const i = stages.indexOf(stageOf(cur));
    const next = stages[i + dir];
    if (!next) return;
    const last = i + dir === stages.length - 1;
    const { error } = await db.from("firm_households").update({ stage: next, ...(last ? { status: "client" } : {}), updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast.error(error.message);
    if (last) toast.success(`Won: now a ${words.client.toLowerCase()}`);
    d.reload();
  };

  return (
    <div>
      <PageHeader title="Pipeline" sub="Prospects by stage. Moving one into the last stage makes them a client.">
        <Link to="/firm/templates" className="text-xs text-[hsl(197,92%,68%)] hover:underline self-center">Edit stages</Link>
      </PageHeader>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {stages.map((s) => {
          const col = prospects.filter((h) => stageOf(h.stage) === s);
          const total = col.reduce((t, h) => t + (h.value_amount || 0), 0);
          return (
            <div key={s} className={`${card} w-64 shrink-0 p-3`}>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold text-white">{s}</p>
                <p className="text-[11px] text-white/45">{col.length} · {money(total)}</p>
              </div>
              <div className="space-y-2">
                {col.map((h) => (
                  <div key={h.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-sm font-semibold text-white truncate">{h.name}</p>
                    <p className="text-[11px] text-white/45">{money(h.value_amount)}{h.city ? ` · ${h.city}` : ""}</p>
                    <div className="mt-2 flex justify-between">
                      <button onClick={() => move(h.id, h.stage, -1)} disabled={stageOf(h.stage) === stages[0]} className="text-white/40 hover:text-white disabled:opacity-20"><ChevronLeft className="h-4 w-4" /></button>
                      <button onClick={() => move(h.id, h.stage, 1)} className="text-white/40 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
                {col.length === 0 && <p className="text-[11px] text-white/30 text-center py-4">Empty</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
