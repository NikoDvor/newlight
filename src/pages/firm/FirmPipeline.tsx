import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { ZONE } from "@/components/firm/FirmLiveBelt";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, card, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { stageStats } from "@/lib/firmOutcomeStats";

export default function FirmPipeline() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const [q, setQ] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const { items: stages } = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages");
  if (d.missing) return <><PageHeader title="Deals" /><NotReady /></>;
  const st = stageStats(d.households as any, stages);
  const open = st.slice(0, -1);
  const openValue = open.reduce((t, x) => t + x.value, 0);
  const stale = open.reduce((t, x) => t + x.stale, 0);
  const clientsWon = d.households.filter((h) => h.status === "client").length;
  if (d.loading) return <><PageHeader title="Deals" /><p className="text-sm text-white/40">Loading…</p></>;
  const prospects = d.households.filter((h) => h.status === "prospect" && (!q || `${h.name} ${h.city || ""}`.toLowerCase().includes(q.toLowerCase())));
  const zoneColor = (i: number) => { if (i >= stages.length - 1) return ZONE.won; const f = i / Math.max(1, stages.length - 1); return f < 0.34 ? ZONE.cold : f < 0.67 ? ZONE.warm : ZONE.hot; };
  const quiet = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() > 30 * 864e5;
  const day = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
  const dropTo = async (id: string, to: string) => {
    const h = d.households.find((x) => x.id === id); if (!h || stageOf(h.stage) === to) return;
    const last = stages.indexOf(to) === stages.length - 1;
    const { error } = await db.from("firm_households").update({ stage: to, ...(last ? { status: "client" } : {}), updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(last ? `Won: ${h.name} is now a ${words.client.toLowerCase()}` : `${h.name} → ${to}`);
    d.reload();
  };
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
      <PageHeader title="Deals" sub={`Every prospect by stage. Moving one into the last stage makes them a ${words.client.toLowerCase()}.`}>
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
          {st.map((x, i) => { const max = Math.max(1, ...st.map((y) => y.count)); return (
            <div key={x.stage} className="min-w-[110px] flex-1">
              <div className="flex h-24 items-end"><div className="w-full rounded-t-lg" style={{ height: `${x.count ? Math.max(8, Math.sqrt(x.count / Math.max(max, x.count)) * 100) : 3}%`, background: `linear-gradient(180deg, ${zoneColor(i)}, transparent 140%)`, opacity: x.count ? 1 : 0.35 }} /></div>
              <p className="mt-1.5 truncate text-[11px] font-semibold text-white">{x.stage}</p>
              <p className="text-[10px] text-white/50">{x.count} · {money(x.value)}</p>
              <p className="text-[10px] text-white/40">{x.avgDays == null ? "—" : `avg ${x.avgDays}d`}{x.stale ? <span className="text-amber-300"> · {x.stale} quiet</span> : null}</p>
              {x.reachRate != null && <p className="text-[10px] text-sky-200/80">{x.reachRate}% reach here</p>}
            </div>
          ); })}
        </div>
        <p className="mt-2 text-[10px] text-white/35">"Reach here" = share of prospects from the stage before that got this far. Quiet = no contact in 30+ days. <Link to="/firm/statistics/funnel" className="text-sky-300 hover:underline">Full outcome stats →</Link></p>
      </div>
      <div className="mb-3 relative max-w-sm">
        <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search prospects`} className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-white/30" />
      </div>
      <p className="mb-2 text-[11px] text-white/40"><span className="hidden sm:inline">Drag a card to another stage, or use the arrows.</span><span className="sm:hidden">Swipe across stages. Use the arrows on a card to move it.</span></p>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:snap-none sm:px-0">
        {stages.map((s, si) => {
          const col = prospects.filter((h) => stageOf(h.stage) === s);
          const total = col.reduce((t, h) => t + (h.value_amount || 0), 0);
          return (
            <div key={s} className={`${card} relative w-[82vw] shrink-0 snap-start overflow-hidden p-3 transition-colors sm:w-64`} style={over === s ? { borderColor: zoneColor(si), background: "hsla(211,96%,60%,.08)" } : undefined}
              onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (drag) dropTo(drag, s); setDrag(null); }}>
              <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: zoneColor(si) }} />
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold" style={{ color: zoneColor(si) }}>{s}</p>
                <p className="text-[11px] text-white/45">{col.length} · {money(total)}</p>
              </div>
              <div className="space-y-2">
                {col.map((h) => (
                  <div key={h.id} draggable onDragStart={() => setDrag(h.id)} onDragEnd={() => setDrag(null)}
                    className={`cursor-grab rounded-xl border border-white/10 bg-white/[0.04] p-3 active:cursor-grabbing ${drag === h.id ? "opacity-40" : ""}`}>
                    <Link to={`/firm/clients?open=${h.id}`} className="block text-sm font-semibold text-white truncate hover:underline">{h.name}</Link>
                    <p className="text-[11px] text-white/45">{money(h.value_amount)}{h.city ? ` · ${h.city}` : ""}</p>
                    <p className={`text-[10px] ${quiet(h.last_contact_at || h.created_at) ? "text-amber-300" : "text-white/35"}`}>{h.last_contact_at ? `Last contact ${day(h.last_contact_at)}` : `Added ${day(h.created_at)}`}{quiet(h.last_contact_at || h.created_at) ? " · quiet 30+ days" : ""}</p>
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
