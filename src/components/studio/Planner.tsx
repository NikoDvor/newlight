// Growth Studio → content planner (Dec 17 2026): a month calendar of dated records for one client (social posts,
// SEO articles). Click a day to plan one, drag to reschedule, unscheduled ideas on the side, counts by status and
// platform. Opening a post edits it in the same form as the tracker, including the review flow.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb, Plus } from "lucide-react";
import { toast } from "sonner";
import { PLATFORM_LABEL, STATUS_TONE, monthGrid, statusLabel, type RecordKind } from "@/lib/studio";
import { listRecords, saveRecord, type Rec } from "@/lib/studioData";
import { IdeasButton, RecordDialog } from "@/components/studio/RecordBoard";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const PLAT_HUE: Record<string, number> = { instagram: 330, facebook: 220, linkedin: 205, tiktok: 175, youtube: 0, x: 0, threads: 280, google_business: 140 };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function Planner({ clientId, module, rk, access, hue }: { clientId: string; module: string; rk: RecordKind; access: StudioAccess; hue: number }) {
  const [rows, setRows] = useState<Rec[] | null>(null);
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [edit, setEdit] = useState<Partial<Rec> | null>(null);
  const accent = (a: number) => `hsla(${hue},90%,62%,${a})`;
  const field = rk.dated || "scheduled_at";
  const load = useCallback(async () => { try { setRows(await listRecords(clientId, module, rk.kind)); } catch (e: any) { toast.error(e?.message || "Couldn't load"); setRows([]); } }, [clientId, module, rk.kind]);
  useEffect(() => { setRows(null); load(); }, [load]);

  const dayOf = (r: Rec) => { const v = r[field]; return v ? (field === "due_on" ? String(v) : iso(new Date(String(v)))) : null; };
  const weeks = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const byDay = useMemo(() => { const m = new Map<string, Rec[]>(); for (const r of rows || []) { const d = dayOf(r); if (d) m.set(d, [...(m.get(d) || []), r]); } return m; }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const ideas = (rows || []).filter((r) => !dayOf(r));
  const inMonth = (rows || []).filter((r) => { const d = dayOf(r); return d && d.slice(0, 7) === `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}`; });
  const today = iso(new Date());

  const reschedule = async (id: string, day: string | null) => {
    const r = (rows || []).find((x) => x.id === id); if (!r || !access.canEdit) return;
    const prevTime = r.scheduled_at ? new Date(r.scheduled_at) : null;
    const when = !day ? null : field === "due_on" ? day : new Date(`${day}T${prevTime ? `${String(prevTime.getHours()).padStart(2, "0")}:${String(prevTime.getMinutes()).padStart(2, "0")}` : "10:00"}`).toISOString();
    try { await saveRecord(r.id, { client_id: r.client_id, module, kind: rk.kind, [field]: when } as any); load(); } catch (e: any) { toast.error(e?.message || "Couldn't move"); }
  };
  const newOn = (day: string) => access.canEdit && setEdit({ status: rk.statuses[0], data: {}, [field]: field === "due_on" ? day : new Date(`${day}T10:00`).toISOString() } as any);
  const platCount = (p: string) => inMonth.filter((r) => (r.data.platforms || []).includes(p)).length;
  const platforms = [...new Set(inMonth.flatMap((r) => r.data.platforms || []))] as string[];

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
      <div className={`${card} p-4`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button onClick={() => setCursor(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))} aria-label="Previous month" className="rounded-md border border-white/10 p-1.5 text-white/70"><ChevronLeft className="h-4 w-4" /></button>
          <p className="w-40 text-center text-sm font-bold text-white">{new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
          <button onClick={() => setCursor(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))} aria-label="Next month" className="rounded-md border border-white/10 p-1.5 text-white/70"><ChevronRight className="h-4 w-4" /></button>
          <button onClick={() => { const d = new Date(); setCursor({ y: d.getFullYear(), m: d.getMonth() }); }} className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/70">Today</button>
          <div className="ml-auto flex flex-wrap gap-1.5 text-[11px]">
            {rk.statuses.map((s) => { const n = inMonth.filter((r) => r.status === s).length; return n ? <span key={s} className={`rounded-full px-2 py-0.5 ${STATUS_TONE(s)}`}>{statusLabel(s)} {n}</span> : null; })}
          </div>
          {access.canEdit && <button onClick={() => newOn(today)} className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.3) }}><Plus className="h-3.5 w-3.5" />Plan a {rk.noun}</button>}
        </div>
        {rows === null ? <p className="py-10 text-center text-sm text-white/45">Loading…</p> : (
          <div className="overflow-x-auto">
            <div className="grid min-w-[720px] grid-cols-7 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="bg-[#0a1120] px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/45">{d}</div>)}
              {weeks.flat().map((day) => { const list = byDay.get(day) || []; const out = Number(day.slice(5, 7)) !== cursor.m + 1; return (
                <div key={day} onDoubleClick={() => newOn(day)} onDragOver={(e) => access.canEdit && e.preventDefault()} onDrop={(e) => reschedule(e.dataTransfer.getData("text/plain"), day)}
                  className={`group min-h-[104px] p-1.5 ${out ? "bg-[#070c16]" : "bg-[#0a1120]"} ${day === today ? "ring-1 ring-inset" : ""}`} style={day === today ? { ["--tw-ring-color" as any]: accent(0.6) } : undefined}>
                  <div className="mb-1 flex items-center justify-between"><span className={`text-[11px] ${out ? "text-white/25" : day === today ? "font-bold text-white" : "text-white/55"}`}>{Number(day.slice(8))}</span>
                    {access.canEdit && <button onClick={() => newOn(day)} aria-label={`Plan on ${day}`} className="hidden rounded p-0.5 text-white/40 hover:text-white group-hover:block"><Plus className="h-3 w-3" /></button>}</div>
                  <div className="space-y-1">{list.slice(0, 4).map((r) => (
                    <button key={r.id} draggable={access.canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => setEdit(r)}
                      className="block w-full truncate rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-1 text-left text-[10.5px] text-white hover:border-white/30">
                      <span className="mr-1 inline-flex gap-0.5 align-middle">{(r.data.platforms || []).slice(0, 4).map((p: string) => <span key={p} className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: `hsl(${PLAT_HUE[p] ?? hue},80%,60%)` }} />)}</span>
                      {r.scheduled_at && field === "scheduled_at" ? <span className="text-white/45">{new Date(r.scheduled_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} </span> : null}{r.title}
                      <span className={`ml-1 rounded px-1 text-[9px] ${STATUS_TONE(r.status)}`}>{statusLabel(r.status)}</span>
                    </button>))}{list.length > 4 && <p className="text-[10px] text-white/45">+{list.length - 4} more</p>}</div>
                </div>); })}
            </div>
          </div>
        )}
        <p className="mt-2 text-[11px] text-white/40">Double-click a day to plan, drag to reschedule, drag onto Ideas to unschedule.</p>
      </div>

      <div className="space-y-4">
        <div className={`${card} p-4`} onDragOver={(e) => access.canEdit && e.preventDefault()} onDrop={(e) => reschedule(e.dataTransfer.getData("text/plain"), null)}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><Lightbulb className="h-3.5 w-3.5 text-amber-300" />Ideas · not scheduled</p>
          {ideas.length === 0 ? <ExampleRows note="No unscheduled ideas:" rows={[{ primary: "Year-end tax planning checklist", meta: "Idea" }]} /> : ideas.map((r) => (
            <button key={r.id} draggable={access.canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => setEdit(r)}
              className="mb-1.5 block w-full truncate rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-left text-[12px] text-white hover:border-white/30">{r.title}</button>
          ))}
          {access.canEdit && <div className="mt-2 flex flex-wrap items-center gap-2"><button onClick={() => setEdit({ status: rk.statuses[0], data: {} })} className="flex items-center gap-1 text-[11px] text-white/55 hover:text-white"><Plus className="h-3 w-3" />Add an idea</button>
            <IdeasButton clientId={clientId} module={module} rk={rk} onAdded={load} /></div>}
        </div>
        {platforms.length > 0 && <div className={`${card} p-4`}>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/70">This month by platform</p>
          {platforms.map((p) => <p key={p} className="flex items-center justify-between border-t border-white/[0.06] py-1.5 text-[12px] text-white"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: `hsl(${PLAT_HUE[p] ?? hue},80%,60%)` }} />{PLATFORM_LABEL[p] || p}</span><span className="text-white/60">{platCount(p)}</span></p>)}
        </div>}
      </div>

      <RecordDialog rec={edit} rk={rk} access={access} hue={hue} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }}
        save={(id, body) => saveRecord(id, { ...body, client_id: clientId, module, kind: rk.kind })} ai={{ clientId, module }} />
    </div>
  );
}
