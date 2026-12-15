import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, card, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { stageStats } from "@/lib/firmOutcomeStats";

export default function FirmPipeline() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const { items: stages } = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages");
  if (d.missing) return <><PageHeader title="Pipeline" /><NotReady /></>;
  const st = stageStats(d.households as any, stages);
  const open = st.slice(0, -1);
  const openValue = open.reduce((t, x) => t + x.value, 0);
  const stale = open.reduce((t, x) => t + x.stale, 0);
  const clientsWon = d.households.filter((h) => h.status === "client").length;
  if (d.loading) return <><PageHeader title="Pipeline" /><p className="text-sm text-white/40">Loading…</p></>;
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
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[{ l: "Open prospects", v: open.reduce((t, x) => t + x.count, 0) }, { l: `Open ${words.value.toLowerCase()}`, v: money(openValue) }, { l: "Quiet 30+ days", v: stale }, { l: `${words.clients} won`, v: clientsWon }].map((k) => (
          <div key={k.l} className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{k.l}</p><p className="mt-1.5 text-2xl font-bold text-white">{k.v}</p></div>
        ))}
      </div>
      <div className={`${card} mb-4 p-4`}>
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Stage stats</p>
        <div className="flex items-end gap-2 overflow-x-auto">
          {st.map((x, i) => { const max = Math.max(1, ...open.map((y) => y.count)); return (
            <div key={x.stage} className="min-w-[110px] flex-1">
              <div className="flex h-24 items-end"><div className="w-full rounded-t-lg" style={{ height: `${Math.min(100, Math.max(6, (x.count / max) * 100))}%`, background: i === st.length - 1 ? "linear-gradient(180deg,hsl(152 70% 48%),hsl(152 70% 30%))" : "linear-gradient(180deg,hsl(211 96% 60%),hsl(211 96% 35%))" }} /></div>
              <p className="mt-1.5 truncate text-[11px] font-semibold text-white">{x.stage}</p>
              <p className="text-[10px] text-white/50">{x.count} · {money(x.value)}</p>
              <p className="text-[10px] text-white/40">{x.avgDays == null ? "—" : `avg ${x.avgDays}d`}{x.stale ? <span className="text-amber-300"> · {x.stale} quiet</span> : null}</p>
              {x.reachRate != null && <p className="text-[10px] text-sky-200/80">{x.reachRate}% reach here</p>}
            </div>
          ); })}
        </div>
        <p className="mt-2 text-[10px] text-white/35">"Reach here" = share of prospects from the stage before that got this far. Quiet = no contact in 30+ days. <Link to="/firm/statistics/funnel" className="text-sky-300 hover:underline">Full outcome stats →</Link></p>
      </div>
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
