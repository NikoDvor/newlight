// Growth Studio → a tracker (Dec 17 2026): one kind of record for one client and module (competitors, keywords,
// AI prompts, campaigns, landing pages, automations…), as a table or a board by status. Add, edit, move between
// statuses, send for the client's review, and the client approves or asks for changes when its access allows.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Columns3, Loader2, Pencil, Plus, Search, Send, Sparkles, Table2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PLATFORM_LABEL, STATUS_TONE, readValue, showValue, statusLabel, type Field, type RecordKind } from "@/lib/studio";
import { scanContent } from "@/lib/compliance/scan";
import { SEV_LABEL } from "@/lib/compliance/rules";
import { aiFill, aiIdeas, deleteRecord, listRecords, review, saveRecord, type Rec } from "@/lib/studioData";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-sm text-white outline-none focus:border-white/30";

export default function RecordBoard({ clientId, module, rk, access, hue }: { clientId: string; module: string; rk: RecordKind; access: StudioAccess; hue: number }) {
  const [rows, setRows] = useState<Rec[] | null>(null);
  const [view, setView] = useState<"table" | "board">("table");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [edit, setEdit] = useState<Partial<Rec> | null>(null);
  const accent = (a: number) => `hsla(${hue},90%,62%,${a})`;
  const listFields = rk.fields.filter((f) => f.list).slice(0, 7);

  const load = useCallback(async () => {
    try { setRows(await listRecords(clientId, module, rk.kind)); } catch (e: any) { toast.error(e?.message || "Couldn't load"); setRows([]); }
  }, [clientId, module, rk.kind]);
  useEffect(() => { setRows(null); load(); }, [load]);

  const shown = useMemo(() => (rows || []).filter((r) => (status === "all" || r.status === status)
    && (!q.trim() || `${r.title} ${JSON.stringify(r.data)}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, status]);

  const move = async (r: Rec, s: string) => {
    try { await saveRecord(r.id, { client_id: r.client_id, module, kind: rk.kind, status: s }); setRows((x) => (x || []).map((y) => (y.id === r.id ? { ...y, status: s } : y))); }
    catch (e: any) { toast.error(e?.message || "Couldn't move"); }
  };
  const sums = listFields.filter((f) => ["number", "money"].includes(f.type)).map((f) => ({ f, v: shown.reduce((n, r) => n + (Number(r.data[f.k]) || 0), 0) }));

  return (
    <div className={`${card} p-4`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-2 text-sm font-bold text-white">{rk.title} <span className="font-normal text-white/45">{rows ? rows.length : ""}</span></p>
        <div className="relative"><Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${rk.noun}s`} className="w-44 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 pl-7 pr-2 text-xs text-white outline-none" /></div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-white/10 bg-[#0b1220] px-2 py-1.5 text-xs text-white">
          <option value="all">Every status</option>{rk.statuses.map((s) => <option key={s} value={s}>{statusLabel(s)} ({(rows || []).filter((r) => r.status === s).length})</option>)}
        </select>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setView("table")} aria-label="Table" className={`rounded-md p-1.5 ${view === "table" ? "bg-white/10 text-white" : "text-white/40"}`}><Table2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setView("board")} aria-label="Board" className={`rounded-md p-1.5 ${view === "board" ? "bg-white/10 text-white" : "text-white/40"}`}><Columns3 className="h-3.5 w-3.5" /></button>
          {access.canEdit && <IdeasButton clientId={clientId} module={module} rk={rk} onAdded={load} />}
          {access.canEdit && <button onClick={() => setEdit({ status: rk.statuses[0], data: {} })} className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.3), boxShadow: `inset 0 0 0 1px ${accent(0.55)}` }}><Plus className="h-3.5 w-3.5" />Add {rk.noun}</button>}
        </div>
      </div>
      {sums.length > 0 && shown.length > 0 && <div className="mb-3 flex flex-wrap gap-3 text-[11px] text-white/55">{sums.map(({ f, v }) => <span key={f.k}>{f.l}: <b className="text-white">{showValue(f, v)}</b></span>)}</div>}

      {rows === null ? <p className="py-8 text-center text-sm text-white/45">Loading…</p> : shown.length === 0 ? (
        (rows.length ? <p className="py-10 text-center text-sm text-white/50">Nothing matches.</p> : <ExampleRows className="py-3" note={access.canEdit ? `No ${rk.noun}s yet. Press "Add ${rk.noun}". They show like this:` : `No ${rk.noun}s yet. They show like this:`} rows={[{ primary: `Example ${rk.noun}`, secondary: "Status · owner · due date", meta: "Draft" }]} />)
      ) : view === "table" ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45">
              <th className="py-2 pr-3 font-semibold">{rk.noun}</th><th className="py-2 pr-3 font-semibold">Status</th>
              {rk.dated && <th className="py-2 pr-3 font-semibold">{rk.dated === "scheduled_at" ? "Scheduled" : "Due"}</th>}
              {listFields.map((f) => <th key={f.k} className="py-2 pr-3 font-semibold">{f.l}</th>)}
            </tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.id} onClick={() => setEdit(r)} className="cursor-pointer border-t border-white/[0.06] hover:bg-white/[0.03]">
                <td className="max-w-[260px] truncate py-2 pr-3 text-white">{r.title}</td>
                <td className="py-2 pr-3"><span className={`rounded-full px-2 py-0.5 text-[10px] ${STATUS_TONE(r.status)}`}>{statusLabel(r.status)}</span></td>
                {rk.dated && <td className="py-2 pr-3 text-[12px] text-white/60">{r[rk.dated] ? new Date(rk.dated === "due_on" ? r.due_on + "T12:00:00" : r.scheduled_at!).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}</td>}
                {listFields.map((f) => <td key={f.k} className="max-w-[200px] truncate py-2 pr-3 text-[12px] text-white/70">{f.type === "url" && r.data[f.k] ? <a href={r.data[f.k]} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-sky-300 hover:underline">{showValue(f, r.data[f.k])}</a> : showValue(f, r.data[f.k])}</td>)}
              </tr>))}</tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {rk.statuses.map((s) => { const col = shown.filter((r) => r.status === s); return (
            <div key={s} className="w-64 shrink-0 rounded-xl border border-white/10 bg-black/20 p-2"
              onDragOver={(e) => access.canEdit && e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); const r = rows.find((x) => x.id === id); if (r && r.status !== s) move(r, s); }}>
              <p className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold text-white/70"><span>{statusLabel(s)}</span><span className="text-white/40">{col.length}</span></p>
              <div className="space-y-2">{col.map((r) => (
                <div key={r.id} draggable={access.canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => setEdit(r)}
                  className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2.5 hover:border-white/25">
                  <p className="text-[13px] text-white">{r.title}</p>
                  {listFields.slice(0, 2).map((f) => r.data[f.k] != null && r.data[f.k] !== "" ? <p key={f.k} className="truncate text-[11px] text-white/50">{f.l}: {showValue(f, r.data[f.k])}</p> : null)}
                </div>))}</div>
            </div>); })}
        </div>
      )}

      <RecordDialog rec={edit} rk={rk} access={access} hue={hue} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }}
        save={(id, body) => saveRecord(id, { ...body, client_id: clientId, module, kind: rk.kind })} ai={{ clientId, module }} />
    </div>
  );
}

/** "Draft with AI": N new records of this kind, saved as drafts (the first status) for the team to review. */
export function IdeasButton({ clientId, module, rk, onAdded }: { clientId: string; module: string; rk: RecordKind; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const items = await aiIdeas({ clientId, module, kind: rk.kind, noun: rk.noun, fields: rk.fields, count, topic });
      let n = 0;
      for (const it of items) {
        const clean: Record<string, any> = {};
        for (const f of rk.fields) if (it.data?.[f.k] != null) clean[f.k] = f.type === "multi" ? (Array.isArray(it.data[f.k]) ? it.data[f.k].filter((x: string) => f.options?.includes(x)) : []) : f.type === "select" && f.options && !f.options.includes(it.data[f.k]) ? null : readValue(f, it.data[f.k]);
        await saveRecord(null, { client_id: clientId, module, kind: rk.kind, title: it.title.slice(0, 200), status: rk.statuses[0], data: { ...clean, ai_draft: true } });
        n++;
      }
      toast.success(`${n} AI drafts added as ${statusLabel(rk.statuses[0]).toLowerCase()}. Review before using.`); setOpen(false); setTopic(""); onAdded();
    } catch (e: any) { toast.error(e?.message || "AI couldn't draft these"); } finally { setBusy(false); }
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-400/10 px-2.5 py-1.5 text-xs text-violet-100"><Sparkles className="h-3.5 w-3.5" />Draft with AI</button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-300" />Draft {rk.noun}s with AI</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <label className="block text-[11px] text-white/50">Focus (optional)<input className={input} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder='e.g. "retirement income for teachers", "Q1 tax season"' autoFocus /></label>
            <label className="block text-[11px] text-white/50">How many<select className={input + " bg-[#0b1220]"} value={count} onChange={(e) => setCount(Number(e.target.value))}>{[3, 5, 8, 12, 20].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <p className="text-[11px] text-white/45">Drafts follow financial-marketing rules (no promised returns, no "best") and land as {statusLabel(rk.statuses[0]).toLowerCase()} for review.</p>
            <button onClick={go} disabled={busy} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Drafting…</> : <><Sparkles className="h-3.5 w-3.5" />Draft {count}</>}</button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function FieldInput({ f, value, onChange, disabled }: { f: Field; value: any; onChange: (v: any) => void; disabled?: boolean }) {
  if (f.type === "long") return <textarea rows={4} className={input} value={value ?? ""} disabled={disabled} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
  if (f.type === "select") return <select className={input + " bg-[#0b1220]"} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}><option value="">—</option>{f.options!.map((o) => <option key={o} value={o}>{PLATFORM_LABEL[o] || o}</option>)}</select>;
  if (f.type === "multi") { const v: string[] = value || []; return (
    <div className="flex flex-wrap gap-1">{f.options!.map((o) => (
      <button type="button" key={o} disabled={disabled} onClick={() => onChange(v.includes(o) ? v.filter((x) => x !== o) : [...v, o])}
        className={`rounded-full border px-2 py-0.5 text-[11px] ${v.includes(o) ? "border-sky-400/60 bg-sky-400/15 text-white" : "border-white/10 text-white/55"}`}>{PLATFORM_LABEL[o] || o}</button>))}</div>); }
  if (f.type === "bool") return <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />Yes</label>;
  const type = f.type === "date" ? "date" : f.type === "datetime" ? "datetime-local" : ["number", "money", "pct"].includes(f.type) ? "number" : "text";
  return <input type={type} step="any" className={input} value={value ?? ""} disabled={disabled} placeholder={f.placeholder || (f.type === "money" ? "$" : f.type === "pct" ? "%" : "")} onChange={(e) => onChange(e.target.value)} />;
}

export function RecordDialog({ rec, rk, access, hue, onClose, onSaved, save, extra, ai }: {
  rec: Partial<Rec> | null; rk: RecordKind; access: StudioAccess; hue: number; onClose: () => void; onSaved: () => void;
  save: (id: string | null, body: Partial<Rec>) => Promise<Rec>; extra?: React.ReactNode; ai?: { clientId: string; module: string };
}) {
  const [filling, setFilling] = useState(false);
  const [title, setTitle] = useState("");
  const [st, setSt] = useState("");
  const [when, setWhen] = useState("");
  const [data, setData] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!rec) return;
    setTitle(rec.title || ""); setSt(rec.status || rk.statuses[0]); setData(rec.data || {}); setNote("");
    setWhen(rk.dated === "due_on" ? rec.due_on || "" : rec.scheduled_at ? new Date(rec.scheduled_at).toISOString().slice(0, 16) : "");
  }, [rec, rk]);
  if (!rec) return null;
  const accent = (a: number) => `hsla(${hue},90%,62%,${a})`;
  // Dec 17 2026: live compliance check as people type or AI fills (rules only, instant). Block-level hits stop
  // "Send for review" and the client's "Approve" (hard stop).
  const mod = ai?.module || "";
  const copyText = [title, ...rk.fields.filter((f) => f.type === "text" || f.type === "long").map((f) => String(data[f.k] || ""))].filter(Boolean).join("\n");
  const cc = copyText.trim().length > 3 ? scanContent(copyText, { channel: mod === "ads" ? "ads" : mod === "social-media" ? "social" : mod === "website" || mod === "landing-pages" ? "website" : mod === "seo" || mod === "ai-visibility" ? "seo" : mod === "funnels" ? "email" : "research", regime: "ria" }) : null;
  const ccBlocked = cc?.verdict === "blocked";
  const ro = !access.canEdit;
  const run = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { await fn(); toast.success(ok); onSaved(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } finally { setBusy(false); } };
  const body = (status = st): Partial<Rec> => {
    const clean: Record<string, any> = { ...(rec.data || {}) };
    for (const f of rk.fields) clean[f.k] = readValue(f, data[f.k]);
    return { title: title.trim(), status, data: clean,
      ...(rk.dated === "due_on" ? { due_on: when || null } : rk.dated === "scheduled_at" ? { scheduled_at: when ? new Date(when).toISOString() : null } : {}) };
  };
  return (
    <Dialog open={!!rec} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2">{rec.id ? <><Pencil className="h-4 w-4" />Edit {rk.noun}</> : <><Plus className="h-4 w-4" />New {rk.noun}</>}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <label className="block text-[11px] text-white/50">Title<input className={input} value={title} disabled={ro} onChange={(e) => setTitle(e.target.value)} placeholder={`Name this ${rk.noun}`} autoFocus /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] text-white/50">Status<select className={input + " bg-[#0b1220]"} value={st} disabled={ro} onChange={(e) => setSt(e.target.value)}>{rk.statuses.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select></label>
            {rk.dated && <label className="block text-[11px] text-white/50">{rk.dated === "due_on" ? "Due" : "Scheduled for"}<input type={rk.dated === "due_on" ? "date" : "datetime-local"} className={input} value={when} disabled={ro} onChange={(e) => setWhen(e.target.value)} /></label>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {rk.fields.map((f) => (
              <label key={f.k} className={`block text-[11px] text-white/50 ${f.type === "long" || f.type === "multi" ? "sm:col-span-2" : ""}`}>{f.l}
                <div className="mt-0.5"><FieldInput f={f} value={data[f.k]} disabled={ro} onChange={(v) => setData({ ...data, [f.k]: v })} /></div></label>
            ))}
          </div>
          {ai && access.canEdit && <button type="button" disabled={filling || !title.trim()} onClick={async () => {
            setFilling(true);
            try {
              const got = await aiFill({ clientId: ai.clientId, module: ai.module, kind: rk.kind, noun: rk.noun, title, data, fields: rk.fields });
              const next = { ...data };
              for (const f of rk.fields) {
                const v = got[f.k]; if (v == null || (next[f.k] != null && next[f.k] !== "" && !(Array.isArray(next[f.k]) && !next[f.k].length))) continue;
                next[f.k] = f.type === "multi" ? (Array.isArray(v) ? v.filter((x: string) => f.options?.includes(x)) : []) : f.type === "select" && f.options && !f.options.includes(v) ? next[f.k] : v;
              }
              setData(next); toast.success("Filled in the empty fields. Review before saving.");
            } catch (e: any) { toast.error(e?.message || "AI couldn't fill this"); } finally { setFilling(false); }
          }} className="flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-400/10 px-3 py-1.5 text-xs text-violet-100 disabled:opacity-50">
            {filling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}Fill empty fields with AI{!title.trim() ? " (add a title first)" : ""}</button>}
          {cc && cc.hits.length > 0 && (
            <div className={`rounded-lg border p-2 text-[12px] ${ccBlocked ? "border-red-500/60 bg-red-500/10 text-red-100" : "border-amber-400/40 bg-amber-400/10 text-amber-100"}`}>
              <p className="font-semibold">{ccBlocked ? "Compliance: not allowed as written. Fix the red items before it's sent or approved." : "Compliance: check these before it goes out."}</p>
              <ul className="mt-1 space-y-0.5">{cc.hits.slice(0, 5).map((h, i) => <li key={i}><b>{SEV_LABEL[h.sev]}:</b> {h.label}{h.text ? ` "${h.text}"` : ""}. <span className="opacity-80">{h.fix}</span></li>)}</ul>
              {cc.hits.length > 5 && <p className="opacity-70 mt-1">+{cc.hits.length - 5} more. Run the full check (with AI) from the module's Compliance check panel.</p>}
            </div>
          )}
          {extra}
          {(rec.data as any)?.review_note && <p className="rounded-lg bg-amber-400/10 p-2 text-[12px] text-amber-100">Client's notes: {(rec.data as any).review_note}</p>}
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            {access.canEdit && <button disabled={busy || !title.trim()} onClick={() => run(() => save(rec.id || null, body()), "Saved")} className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ background: accent(0.4) }}>Save</button>}
            {access.isStaff && rec.id && rk.statuses.includes("in_review") && rec.status !== "in_review" && <button disabled={busy || !title.trim() || ccBlocked} title={ccBlocked ? "Blocked by the compliance check" : undefined} onClick={() => run(() => save(rec.id!, body("in_review")), "Sent to the client for review")} className="flex items-center gap-1 rounded-lg bg-sky-500/80 px-3 py-2 text-xs font-semibold text-white"><Send className="h-3.5 w-3.5" />Send for review</button>}
            {!access.isStaff && access.canReview && rec.id && rec.status === "in_review" && <>
              <input className={input + " max-w-xs"} placeholder="Notes for NewLight" value={note} onChange={(e) => setNote(e.target.value)} />
              <button disabled={busy || ccBlocked} title={ccBlocked ? "Blocked by the compliance check" : undefined} onClick={() => run(() => review("record", rec.id!, "approved", note), "Approved")} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"><Check className="h-3.5 w-3.5" />Approve</button>
              <button disabled={busy || !note.trim()} onClick={() => run(() => review("record", rec.id!, "changes", note), "Sent back with your notes")} className="flex items-center gap-1 rounded-lg border border-amber-400/40 px-3 py-2 text-xs text-amber-200"><X className="h-3.5 w-3.5" />Ask for changes</button>
            </>}
            {access.isStaff && rec.id && <button disabled={busy} onClick={() => { if (window.confirm(`Delete this ${rk.noun}?`)) run(() => deleteRecord(rec.id!), "Deleted"); }} className="ml-auto flex items-center gap-1 text-[11px] text-red-300/80"><Trash2 className="h-3 w-3" />Delete</button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
