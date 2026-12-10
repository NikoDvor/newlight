import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Download, FileText, Loader2, Paperclip, Plus, Square, StickyNote, Trash2, Wrench, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { HistMeeting } from "@/lib/clientHistory";
import { meetingKindLabel } from "@/lib/clientHistory";

/**
 * Client vault (Dec 10 2026, Niko): everything from every meeting with the client, kept in their profile —
 * files we showed them, meeting notes, issues they raised and homework (theirs or ours), each tied to the meeting
 * it came from. Table client_vault_items; files in the private 'client-vault' bucket (signed links to open).
 */
const db = supabase as any;
type Kind = "note" | "file" | "issue" | "homework";
interface Item {
  id: string; client_id: string; event_id: string | null; kind: Kind; title: string; body: string | null;
  file_path: string | null; file_name: string | null; mime_type: string | null; size_bytes: number | null;
  assigned_to: "client" | "newlight" | null; status: "open" | "done"; due_on: string | null; done_at: string | null; created_at: string;
}
const KIND: Record<Kind, { l: string; icon: any; tone: string }> = {
  note: { l: "Meeting notes", icon: StickyNote, tone: "text-sky-300" },
  file: { l: "File shown", icon: FileText, tone: "text-violet-300" },
  issue: { l: "Issue", icon: Wrench, tone: "text-red-300" },
  homework: { l: "Homework", icon: BookOpen, tone: "text-amber-300" },
};
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const inp = "bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white";
const day = (s: string | null) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
const size = (n: number | null) => (!n ? "" : n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** What an empty vault looks like once it's used — shown greyed out as a template (Niko: no empty modules). */
const EXAMPLES: { kind: Kind; title: string; body: string; meta: string }[] = [
  { kind: "note", title: "Weekly meeting — campaign review", body: "Went over last week's leads and the ad results. Agreed to test a new headline.", meta: "Example · from a service meeting" },
  { kind: "file", title: "Q1 results report.pdf", body: "The report we screen-shared in the meeting.", meta: "Example · 1.2 MB" },
  { kind: "issue", title: "Booking link not showing on their site", body: "Client raised it; website team to fix.", meta: "Example · open" },
  { kind: "homework", title: "Send 3 client testimonials", body: "Client owes us — due before the next meeting.", meta: "Example · client · due next week" },
];

/** eventId: the "this meeting" version shown on a calendar meeting — logs straight to that meeting (Dec 10 2026). */
export function ClientVault({ clientId, meetings, onChange, eventId }: { clientId: string; meetings: HistMeeting[]; onChange?: (items: Item[]) => void; eventId?: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState<Kind | "all" | "open">("all");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ kind: Kind; event_id: string; title: string; body: string; assigned_to: "client" | "newlight"; due_on: string; file: File | null }>(
    { kind: "note", event_id: eventId || "", title: "", body: "", assigned_to: "client", due_on: "", file: null });

  const load = async () => {
    let q = db.from("client_vault_items").select("*").eq("client_id", clientId);
    if (eventId) q = q.eq("event_id", eventId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) { setMissing(/client_vault_items/.test(error.message || "")); setItems([]); return; }
    if (items !== null) onChange?.(data || []); // refresh the journey/timeline after a change, not on first load
    setItems(data || []);
  };
  useEffect(() => { load(); }, [clientId, eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Service meetings first (that's where the weekly files come from), then onboarding, then sales.
  const meetingOpts = useMemo(() => [...meetings].sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .sort((a, b) => ["service", "onboarding", "sales"].indexOf(a.phase) - ["service", "onboarding", "sales"].indexOf(b.phase)), [meetings]);
  const meetingName = (id: string | null) => { const m = meetings.find((x) => x.id === id); return m ? `${meetingKindLabel(m.kind)} · ${day(m.starts_at)}` : null; };

  const save = async () => {
    if (!form.title.trim() && !form.file) return toast.error("Give it a title (or attach a file)");
    setBusy(true);
    let file_path: string | null = null;
    if (form.file) {
      if (form.file.size > 50 * 1024 * 1024) { setBusy(false); return toast.error("Files can be up to 50 MB"); }
      const safe = form.file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
      file_path = `${clientId}/${crypto.randomUUID()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("client-vault").upload(file_path, form.file, { contentType: form.file.type || undefined });
      if (upErr) { setBusy(false); return toast.error(`Upload failed: ${upErr.message}`); }
    }
    const { error } = await db.from("client_vault_items").insert({
      client_id: clientId, event_id: form.event_id || null, kind: form.file && form.kind === "note" ? "file" : form.kind,
      title: form.title.trim() || form.file?.name || "Untitled", body: form.body.trim() || null,
      file_path, file_name: form.file?.name || null, mime_type: form.file?.type || null, size_bytes: form.file?.size || null,
      assigned_to: form.kind === "homework" ? form.assigned_to : null, due_on: form.kind === "homework" && form.due_on ? form.due_on : null,
    });
    setBusy(false);
    if (error) return toast.error(/row-level security/i.test(error.message) ? "Only the person whose calendar this meeting is on (or an admin) can log to it." : error.message);
    toast.success("Saved to the client's vault");
    setForm({ kind: form.kind, event_id: eventId || form.event_id, title: "", body: "", assigned_to: "client", due_on: "", file: null });
    setAdding(false); load();
  };
  const toggle = async (it: Item) => {
    const done = it.status !== "done";
    await db.from("client_vault_items").update({ status: done ? "done" : "open", done_at: done ? new Date().toISOString() : null }).eq("id", it.id);
    load();
  };
  const remove = async (it: Item) => {
    if (!window.confirm(`Delete "${it.title}" from the vault? This can't be undone.`)) return;
    if (it.file_path) await supabase.storage.from("client-vault").remove([it.file_path]);
    const { error } = await db.from("client_vault_items").delete().eq("id", it.id);
    if (error) return toast.error("Only an admin can delete vault items.");
    load();
  };
  const open = async (it: Item) => {
    if (!it.file_path) return;
    const { data, error } = await supabase.storage.from("client-vault").createSignedUrl(it.file_path, 300);
    if (error || !data?.signedUrl) return toast.error("Couldn't open the file");
    window.open(data.signedUrl, "_blank", "noopener");
  };

  const list = (items || []).filter((x) => filter === "all" || (filter === "open" ? (x.kind === "issue" || x.kind === "homework") && x.status === "open" : x.kind === filter));
  const groups = useMemo(() => {
    const g = new Map<string, Item[]>();
    list.forEach((x) => { const k = x.event_id || "none"; g.set(k, [...(g.get(k) || []), x]); });
    return Array.from(g.entries());
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (k: Kind) => (items || []).filter((x) => x.kind === k).length;
  const openN = (items || []).filter((x) => (x.kind === "issue" || x.kind === "homework") && x.status === "open").length;

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{eventId ? "This meeting's vault · notes, files shown, issues & homework" : "Vault · files, notes, issues & homework from every meeting"}</p>
        <button type="button" onClick={() => setAdding((v) => !v)} disabled={missing}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white disabled:opacity-40"><Plus className="h-3.5 w-3.5" /> Add</button>
      </div>
      {missing && <p className="text-xs text-amber-300 mb-2">The vault is being set up — it opens as soon as the database update finishes.</p>}

      {adding && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 mb-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <button key={k} type="button" onClick={() => setForm((f) => ({ ...f, kind: k }))}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold ${form.kind === k ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/55"}`}>{KIND[k].l}</button>
            ))}
          </div>
          {!eventId && <select value={form.event_id} onChange={(e) => setForm((f) => ({ ...f, event_id: e.target.value }))} className={`${inp} w-full`}>
            <option value="" className="bg-[hsl(215,35%,12%)]">Not from a specific meeting</option>
            {meetingOpts.map((m) => <option key={m.id} value={m.id} className="bg-[hsl(215,35%,12%)]">{meetingKindLabel(m.kind)} · {day(m.starts_at)}</option>)}
          </select>}
          <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder={form.kind === "note" ? "Meeting title, e.g. Weekly review" : form.kind === "file" ? "What it is (optional — uses the file name)" : form.kind === "issue" ? "The issue they raised" : "The homework"} className={`${inp} w-full`} />
          <textarea value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} rows={form.kind === "note" ? 5 : 2}
            placeholder={form.kind === "note" ? "What was covered, decisions, next steps…" : "Details (optional)"} className={`${inp} w-full`} />
          {form.kind === "homework" && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
              Who owes it
              <select value={form.assigned_to} onChange={(e) => setForm((f) => ({ ...f, assigned_to: e.target.value as any }))} className={inp}>
                <option value="client" className="bg-[hsl(215,35%,12%)]">The client</option>
                <option value="newlight" className="bg-[hsl(215,35%,12%)]">NewLight</option>
              </select>
              Due <input type="date" value={form.due_on} onChange={(e) => setForm((f) => ({ ...f, due_on: e.target.value }))} className={inp} />
            </div>
          )}
          <label className="flex items-center gap-2 text-xs text-white/60">
            <Paperclip className="h-3.5 w-3.5" /> {form.file ? `${form.file.name} · ${size(form.file.size)}` : "Attach a file (optional, up to 50 MB)"}
            <input type="file" className="hidden" onChange={(e) => setForm((f) => ({ ...f, file: e.target.files?.[0] || null }))} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 rounded-lg bg-[hsl(197,100%,45%)] text-xs font-semibold text-white disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save to vault"}</button>
            <button type="button" onClick={() => setAdding(false)} className="px-3 py-1.5 rounded-lg text-xs text-white/60">Cancel</button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 mb-3">
        {([["all", `All ${(items || []).length}`], ["open", `Open issues & homework ${openN}`], ["note", `Notes ${count("note")}`], ["file", `Files ${count("file")}`], ["issue", `Issues ${count("issue")}`], ["homework", `Homework ${count("homework")}`]] as [any, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${filter === k ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/55 hover:text-white"}`}>{l}</button>
        ))}
      </div>

      {items === null ? <Loader2 className="h-4 w-4 animate-spin text-white/40" /> : (items.length === 0 ? (
        <div className="space-y-2 opacity-50">
          <p className="text-[11px] text-white/60">Nothing saved yet — this is how it fills in after each meeting:</p>
          {EXAMPLES.map((x, i) => { const K = KIND[x.kind]; const I = K.icon; return (
            <div key={i} className="flex items-start gap-2 rounded-lg border border-dashed border-white/15 p-2">
              <I className={`h-4 w-4 mt-0.5 ${K.tone}`} />
              <div className="min-w-0"><p className="text-sm text-white">{x.title}</p><p className="text-xs text-white/55">{x.body}</p><p className="text-[10px] text-white/40">{K.l} · {x.meta}</p></div>
            </div>
          ); })}
        </div>
      ) : list.length === 0 ? <p className="text-xs text-white/45">Nothing for this filter.</p> : (
        <div className="space-y-3">
          {groups.map(([ev, rows]) => (
            <div key={ev}>
              <p className="text-[11px] text-white/45 mb-1">{ev === "none" ? "Not from a specific meeting" : meetingName(ev) || "Meeting"}</p>
              <ul className="space-y-1.5">
                {rows.map((it) => { const K = KIND[it.kind]; const I = K.icon; const task = it.kind === "issue" || it.kind === "homework"; return (
                  <li key={it.id} className="group flex items-start gap-2 rounded-lg border border-white/10 p-2">
                    {task ? (
                      <button type="button" onClick={() => toggle(it)} className="mt-0.5 text-white/60 hover:text-white" aria-label={it.status === "done" ? "Reopen" : "Mark done"}>
                        {it.status === "done" ? <CheckSquare className="h-4 w-4 text-emerald-400" /> : <Square className="h-4 w-4" />}
                      </button>
                    ) : <I className={`h-4 w-4 mt-0.5 ${K.tone}`} />}
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm ${it.status === "done" ? "line-through text-white/40" : "text-white"}`}>{it.title}</p>
                      {it.body && <p className="text-xs text-white/60 whitespace-pre-wrap break-words">{it.body}</p>}
                      <p className="text-[10px] text-white/40">
                        <span className={K.tone}>{K.l}</span> · {day(it.created_at)}
                        {it.kind === "homework" && it.assigned_to ? ` · owed by ${it.assigned_to === "client" ? "the client" : "NewLight"}` : ""}
                        {it.due_on ? ` · due ${day(it.due_on)}` : ""}{it.done_at ? ` · done ${day(it.done_at)}` : ""}
                      </p>
                      {it.file_path && (
                        <button type="button" onClick={() => open(it)} className="mt-1 inline-flex items-center gap-1 text-xs text-sky-300 hover:underline">
                          <Download className="h-3 w-3" />{it.file_name}{it.size_bytes ? ` · ${size(it.size_bytes)}` : ""}
                        </button>
                      )}
                    </div>
                    <button type="button" onClick={() => remove(it)} className="opacity-0 group-hover:opacity-100 text-white/40 hover:text-red-300" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </li>
                ); })}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
