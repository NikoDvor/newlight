import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, CalendarClock, StickyNote, Save } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card, db, money } from "@/pages/firm/firmUi";
import { useFirmTemplate } from "@/pages/firm/firmTemplateHook";
import { useActingUser } from "./repContext";

/**
 * Salesman "My Prospects" (Dec 15 2026): the people I booked (prospects I created from a call), where each one sits
 * in the firm's pipeline, their next meeting and my notes. A salesman never sees the firm's client book.
 */
interface P { id: string; name: string; status: string; stage: string | null; primary_phone: string | null; primary_email: string | null; city: string | null; state: string | null; value_amount: number | null; last_contact_at: string | null; notes: string | null; created_at: string }

export default function RepProspects() {
  const { firm, words } = useFirm();
  const acting = useActingUser();
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const [rows, setRows] = useState<P[] | null>(null);
  const [next, setNext] = useState<Record<string, { at: string; kind: string }>>({});
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    if (!acting.id) return;
    const [{ data }, { data: m }] = await Promise.all([
      db.from("firm_households").select("id, name, status, stage, primary_phone, primary_email, city, state, value_amount, last_contact_at, notes, created_at").eq("client_id", firm.id).eq("created_by", acting.id).order("created_at", { ascending: false }).limit(2000),
      db.from("firm_meetings").select("household_id, starts_at, kind").eq("client_id", firm.id).eq("rep_id", acting.id).is("outcome", null).gte("starts_at", new Date().toISOString()).order("starts_at"),
    ]);
    setRows(data || []);
    const nx: Record<string, { at: string; kind: string }> = {};
    for (const x of m || []) if (x.household_id && !nx[x.household_id]) nx[x.household_id] = { at: x.starts_at, kind: x.kind };
    setNext(nx);
  }, [firm.id, acting.id]);
  useEffect(() => { load(); }, [load]);

  const list = (rows || []).filter((r) => !q || `${r.name} ${r.city || ""}`.toLowerCase().includes(q.toLowerCase()));
  const won = stages[stages.length - 1];
  const stageIdx = (r: P) => (r.status === "client" ? stages.length - 1 : Math.max(0, stages.indexOf(r.stage || stages[0])));
  const saveNote = async (r: P) => {
    if (acting.readOnly) return toast.info("Preview only.");
    const stamp = new Date().toLocaleDateString([], { month: "short", day: "numeric" });
    const notes = [`${stamp}: ${note.trim()}`, r.notes || ""].filter(Boolean).join("\n");
    const { error } = await db.from("firm_households").update({ notes, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success("Note saved"); setNote(""); load();
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="My Prospects" sub={`Everyone you've booked, where they are in the firm's pipeline and their next meeting. When one becomes a ${words.client.toLowerCase()}, it counts as your win.`} />
      <div className="mb-3 relative max-w-xs"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full rounded-lg border border-white/10 bg-white/5 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-white/30" /></div>
      {rows === null ? <p className="text-sm text-white/40">Loading…</p> : !list.length ? (
        <div className={`${card} p-8 text-center text-sm text-white/55`}>No prospects yet. Book a meeting from the <Link to="/rep/dialer" className="text-[hsl(197,100%,68%)] hover:underline">Dialer</Link> and they show up here.</div>
      ) : (
        <div className="space-y-2">
          {list.map((r) => {
            const i = stageIdx(r); const nx = next[r.id]; const isOpen = open === r.id;
            return (
              <div key={r.id} className={card}>
                <button onClick={() => { setOpen(isOpen ? null : r.id); setNote(""); }} className="grid w-full grid-cols-1 gap-2 p-4 text-left sm:grid-cols-[1.4fr_1.6fr_1fr] sm:items-center">
                  <span><span className="block text-sm font-semibold text-white">{r.name}</span><span className="text-[11px] text-white/45">{[r.city, r.state].filter(Boolean).join(", ")}{r.value_amount ? ` · ${money(r.value_amount)}` : ""}</span></span>
                  <span className="flex items-center gap-1">
                    {stages.map((s, k) => <span key={s} title={s} className="h-1.5 flex-1 rounded-full" style={{ background: k <= i ? (r.status === "client" || r.stage === won ? "hsl(152,62%,50%)" : "hsl(197,92%,58%)") : "hsla(0,0%,100%,.08)" }} />)}
                    <span className="ml-2 shrink-0 text-[11px] text-white/60">{r.status === "client" ? `${words.client} ✓` : r.stage || stages[0]}</span>
                  </span>
                  <span className="text-[11px] text-white/55 sm:text-right">{nx ? <span className="inline-flex items-center gap-1 text-sky-200"><CalendarClock className="h-3 w-3" /> {nx.kind} · {new Date(nx.at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span> : r.status === "client" ? "Won" : "No meeting set"}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-white/[0.06] px-4 pb-4 pt-3 text-sm">
                    <p className="text-white/70">{[r.primary_phone, r.primary_email].filter(Boolean).join(" · ") || "No contact details"}</p>
                    {r.notes && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.02] p-2 font-sans text-[12px] text-white/65">{r.notes}</pre>}
                    <div className="mt-2 flex gap-2">
                      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" className="flex-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white" />
                      <button disabled={!note.trim()} onClick={() => saveNote(r)} className="inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,55%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><Save className="h-3.5 w-3.5" /> Save</button>
                    </div>
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-white/40"><StickyNote className="h-3 w-3" /> Log meeting outcomes in <Link to="/rep/meetings" className="text-[hsl(197,100%,68%)] hover:underline">My Meetings</Link>; that moves them through the stages.</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
