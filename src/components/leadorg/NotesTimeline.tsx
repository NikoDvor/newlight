import { useCallback, useEffect, useState } from "react";
import { Bot, Loader2, Pin, PinOff, Plus, User } from "lucide-react";
import { toast } from "sonner";
import { NOTE_CATEGORIES, SOURCE_LABEL, addLeadNote, categorize, filterNotes, isAiSource, loadLeadNotes, setNotePinned, type NoteCategory, type NoteEntry, type NoteFilter } from "@/lib/leadNotes";

/**
 * The notes timeline on a profile (Dec 23 2026): every AI and manual note with its date, source badge and category,
 * filters (All / AI / Manual / category), pins, and a box to add a note. AI notes can't be edited: "Correct" adds a
 * manual note under them. Rules in src/lib/leadNotes.ts.
 */
const catLabel = (c: NoteCategory) => NOTE_CATEGORIES.find((x) => x.k === c)?.l || "General";
const fmt = (iso: string) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export function NotesTimeline({ leadId, householdId, compact = false }: { leadId?: string | null; householdId?: string | null; compact?: boolean }) {
  const [list, setList] = useState<NoteEntry[] | null>(null);
  const [f, setF] = useState<NoteFilter>("all");
  const [text, setText] = useState("");
  const [cat, setCat] = useState<NoteCategory | "">("");
  const [corrects, setCorrects] = useState<NoteEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setList(await loadLeadNotes({ leadId, householdId })); }, [leadId, householdId]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true);
    const { error } = await addLeadNote({ leadId, householdId, body: text, category: (cat || undefined) as NoteCategory | undefined, corrects: corrects?.id ?? null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setText(""); setCat(""); setCorrects(null); load();
  };
  const pin = async (n: NoteEntry) => {
    if (!n.id) return;
    const { error } = await setNotePinned(n.id, !n.pinned);
    if (error) toast.error(error.message); else load();
  };

  const shown = list ? filterNotes(list, f) : [];
  const chip = (on: boolean) => `rounded-full border px-2 py-0.5 text-[11px] font-semibold ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55 hover:text-white"}`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {(["all", "ai", "manual"] as NoteFilter[]).map((k) => <button key={k} className={chip(f === k)} onClick={() => setF(k)}>{k === "all" ? "All" : k === "ai" ? "AI" : "Manual"}</button>)}
        {!compact && NOTE_CATEGORIES.map((c) => <button key={c.k} className={chip(f === c.k)} onClick={() => setF(c.k)}>{c.l}</button>)}
      </div>
      <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2">
        {corrects && <p className="mb-1 text-[11px] text-amber-200">Correcting the {SOURCE_LABEL[corrects.source]} note from {fmt(corrects.at)} <button className="underline" onClick={() => setCorrects(null)}>cancel</button></p>}
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note…" className="w-full resize-y rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-sm text-white placeholder:text-white/30" />
        <div className="mt-1.5 flex items-center gap-2">
          <select value={cat} onChange={(e) => setCat(e.target.value as NoteCategory)} className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-white">
            <option value="">Category: {text.trim() ? `${catLabel(categorize(text))} (auto)` : "auto"}</option>
            {NOTE_CATEGORIES.map((c) => <option key={c.k} value={c.k}>{c.l}</option>)}
          </select>
          <button disabled={busy || !text.trim()} onClick={save} className="ml-auto inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,56%)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40">{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}Add note</button>
        </div>
      </div>
      {list === null ? <div className="py-4 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin text-white/40" /></div>
        : !shown.length ? <p className="py-3 text-center text-[12px] text-white/45">No notes{f !== "all" ? " here" : " yet"}. AI call and meeting notes land here on their own.</p>
        : <ul className="space-y-1.5">
          {shown.map((n) => {
            const ai = isAiSource(n.source);
            return (
              <li key={n.key} className={`rounded-lg border p-2 ${n.pinned ? "border-amber-400/40 bg-amber-400/[0.05]" : "border-white/10 bg-white/[0.02]"} ${n.corrects ? "ml-4" : ""}`}>
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-bold ${ai ? "bg-violet-500/20 text-violet-200" : "bg-white/10 text-white/75"}`}>{ai ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}{SOURCE_LABEL[n.source]}{!ai && n.author ? ` · ${n.author}` : ""}</span>
                  <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-white/60">{catLabel(n.category)}</span>
                  <span className="text-white/40">{fmt(n.at)}</span>
                  <span className="ml-auto flex gap-1">
                    {ai && <button className="text-white/45 underline hover:text-white" onClick={() => setCorrects(n)}>Correct</button>}
                    {n.id && <button title={n.pinned ? "Unpin" : "Pin"} onClick={() => pin(n)} className="text-white/45 hover:text-white">{n.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}</button>}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-white/85">{n.body}</p>
              </li>
            );
          })}
        </ul>}
    </div>
  );
}
