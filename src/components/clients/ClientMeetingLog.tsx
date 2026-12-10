import { useEffect, useState } from "react";
import { CalendarPlus, Loader2, Paperclip, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { HistMeeting } from "@/lib/clientHistory";

/**
 * Manual meeting logging (Dec 10 2026, Niko): nothing automated. From the client's profile, staff log a meeting or a
 * phone call (date, time, notes, file) and edit / cancel / move existing ones — including the rest of a recurring
 * series — or add a one-off outlier. Meetings aren't assigned: whoever logs it with their own account is shown as
 * the person who attended. Rows go on the logger's own calendar (bdr_calendar_events, source 'manual') with the
 * reminder stamps pre-set so no automatic reminders ever go out; notes + file also land in the client vault.
 */
const db = supabase as any;
const inp = "bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white";
const btn = "px-3 py-1.5 rounded-lg text-xs font-semibold";
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

type Me = { id: string; name: string; calendarId: string | null };
let meCache: Promise<Me | null> | null = null;
function loadMe(): Promise<Me | null> {
  if (!meCache) meCache = (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const [{ data: emp }, { data: cals }] = await Promise.all([
      db.from("employee_profiles").select("full_name").eq("user_id", user.id).maybeSingle(),
      db.from("bdr_calendars").select("id, calendar_type, is_template").eq("user_id", user.id),
    ]);
    const own = ((cals || []) as any[]).filter((c) => !c.is_template);
    const cal = own.find((c) => c.calendar_type === "service") || own[0] || null;
    return { id: user.id, name: (emp?.full_name || user.email || "Staff").replace(/\s*\(service\)\s*$/i, ""), calendarId: cal?.id || null };
  })().catch(() => { meCache = null; return null; });
  return meCache;
}
function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { loadMe().then(setMe); }, []);
  return me;
}
const stamp = (me: Me) => ({ logged_by_user_id: me.id, logged_by_name: me.name, logged_at: new Date().toISOString() });

async function saveToVault(clientId: string, eventId: string, title: string, notes: string, file: File | null) {
  if (!notes.trim() && !file) return null;
  let file_path: string | null = null;
  if (file) {
    if (file.size > 50 * 1024 * 1024) return "Files can be up to 50 MB — the meeting saved without it.";
    file_path = `${clientId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_").slice(-120)}`;
    const { error } = await supabase.storage.from("client-vault").upload(file_path, file, { contentType: file.type || undefined });
    if (error) return `The meeting saved, but the file upload failed: ${error.message}`;
  }
  const { error } = await db.from("client_vault_items").insert({
    client_id: clientId, event_id: eventId, kind: file ? "file" : "note", title, body: notes.trim() || null,
    file_path, file_name: file?.name || null, mime_type: file?.type || null, size_bytes: file?.size || null,
  });
  return error ? `The meeting saved, but the vault entry failed: ${error.message}` : null;
}

const TYPES = [
  { v: "service", l: "Service meeting", kind: "service", phase: "service", phone: false },
  { v: "check_in", l: "Check-in", kind: "check_in", phase: "service", phone: false },
  { v: "onboarding", l: "Onboarding meeting", kind: "onboarding", phase: "onboarding", phone: false },
  { v: "phone", l: "Phone call", kind: "check_in", phase: "service", phone: true },
] as const;

/** "Log a meeting or call" — on the client profile. Past date = attended by you; future date = an added (outlier) meeting. */
export function LogMeeting({ clientId, clientName, onDone }: { clientId: string; clientName: string; onDone: () => void }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const [f, setF] = useState({ type: "service", date: toDate(now), time: toTime(now), mins: 30, notes: "", file: null as File | null });
  const t = TYPES.find((x) => x.v === f.type)!;
  const start = new Date(`${f.date}T${f.time || "09:00"}`);
  const future = start.getTime() > Date.now() + 5 * 60_000;

  const save = async () => {
    if (!me) return toast.error("Still loading your account — try again in a second");
    if (!me.calendarId) return toast.error("Your account has no calendar yet. In Calendars → Templates, assign yourself the Service Calendar, then log again.");
    if (isNaN(start.getTime())) return toast.error("Pick a date and time");
    setBusy(true);
    const nowIso = new Date().toISOString();
    const { data: ev, error } = await db.from("bdr_calendar_events").insert({
      user_id: me.id, calendar_id: me.calendarId, client_id: clientId,
      title: `${t.l} — ${clientName}`, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + f.mins * 60_000).toISOString(),
      meeting_kind: t.kind, source: "manual", attendance: future ? "pending" : "attended", notes: f.notes.trim() || null,
      reminder_24h_sent_at: nowIso, reminder_3h_sent_at: nowIso, reminder_15m_sent_at: nowIso,
      metadata: { manual_log: true, channel: t.phone ? "phone" : "meeting", phase: t.phase, ...stamp(me) },
    }).select("id").single();
    if (error || !ev) { setBusy(false); return toast.error(error?.message || "Couldn't save"); }
    const warn = await saveToVault(clientId, ev.id, `${t.l} notes — ${start.toLocaleDateString()}`, f.notes, f.file);
    setBusy(false);
    if (warn) toast.error(warn); else toast.success(future ? `${t.l} added for ${start.toLocaleDateString()}` : `${t.l} logged — you're shown as attending`);
    setF({ type: f.type, date: toDate(new Date()), time: toTime(new Date()), mins: 30, notes: "", file: null });
    setOpen(false); onDone();
  };

  if (!open) return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => { setF((x) => ({ ...x, type: "service" })); setOpen(true); }} className={`${btn} bg-white/10 text-white hover:bg-white/15 inline-flex items-center gap-1.5`}><CalendarPlus className="h-3.5 w-3.5" />Log a meeting</button>
      <button type="button" onClick={() => { setF((x) => ({ ...x, type: "phone" })); setOpen(true); }} className={`${btn} bg-white/[0.05] text-white/80 hover:bg-white/10 inline-flex items-center gap-1.5`}><Phone className="h-3.5 w-3.5" />Log a phone call</button>
    </div>
  );
  return (
    <div className="rounded-2xl border border-sky-400/25 bg-sky-400/[0.04] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Log a meeting or call · {clientName}</p>
        <button type="button" onClick={() => setOpen(false)} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={inp}>{TYPES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select>
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inp} />
        <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className={inp} />
        <select value={f.mins} onChange={(e) => setF({ ...f, mins: Number(e.target.value) })} className={inp}>{[10, 15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
      </div>
      <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={4} placeholder="Meeting notes — what was covered, decisions, next steps"
        className={`${inp} w-full`} />
      <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
        <Paperclip className="h-3.5 w-3.5" />
        <span>{f.file ? f.file.name : "Attach the file you showed them (optional, up to 50 MB)"}</span>
        <input type="file" className="hidden" onChange={(e) => setF({ ...f, file: e.target.files?.[0] || null })} />
        {f.file && <button type="button" onClick={(e) => { e.preventDefault(); setF({ ...f, file: null }); }} className="text-white/40 hover:text-white">remove</button>}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-white/50">
          {future ? "Future date: added as an upcoming one-off meeting on your calendar. No reminders are sent." : `Logged as attended by ${me?.name || "you"}. Notes and file go to their vault.`}
        </p>
        <button type="button" disabled={busy} onClick={save} className={`${btn} bg-sky-500 text-white hover:bg-sky-400 disabled:opacity-50 inline-flex items-center gap-1.5`}>
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{future ? "Add meeting" : "Save"}
        </button>
      </div>
    </div>
  );
}

const STATUS = [
  { v: "pending", l: "Upcoming" }, { v: "attended", l: "Attended" }, { v: "no_show", l: "No-show" }, { v: "cancelled", l: "Cancelled" },
];

/** Edit one meeting: move it (optionally with every later one in its recurring series), change status, notes, add a file, end the series. */
export function MeetingEditor({ m, clientId, onDone }: { m: HistMeeting; clientId: string; onDone: () => void }) {
  const me = useMe();
  const s0 = new Date(m.starts_at);
  const mins = m.ends_at ? Math.max(5, Math.round((Date.parse(m.ends_at) - s0.getTime()) / 60_000)) : 30;
  const [f, setF] = useState({ date: toDate(s0), time: toTime(s0), status: m.attendance && STATUS.some((x) => x.v === m.attendance) ? m.attendance : "pending",
    notes: m.notes || "", file: null as File | null, shiftSeries: false });
  const [busy, setBusy] = useState(false);

  const later = async () => {
    if (!m.series) return [] as any[];
    const { data } = await db.from("bdr_calendar_events").select("id, starts_at, ends_at, attendance").eq("recurrence_series_id", m.series).gt("starts_at", m.starts_at);
    return ((data || []) as any[]).filter((e) => !e.attendance || e.attendance === "pending");
  };

  const save = async () => {
    if (!me) return toast.error("Still loading your account — try again in a second");
    const start = new Date(`${f.date}T${f.time}`);
    if (isNaN(start.getTime())) return toast.error("Pick a date and time");
    setBusy(true);
    const delta = start.getTime() - s0.getTime();
    const attending = f.status === "attended";
    const md = { ...(m.metadata || {}), ...(attending || f.notes !== (m.notes || "") || f.file ? stamp(me) : {}) };
    const { error } = await db.from("bdr_calendar_events").update({
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + mins * 60_000).toISOString(),
      attendance: f.status, notes: f.notes.trim() || null, metadata: md,
      ...(delta ? { reschedule_count: m.reschedules + 1 } : {}),
    }).eq("id", m.id);
    if (error) { setBusy(false); return toast.error(error.message); }
    let moved = 0;
    if (delta && f.shiftSeries) {
      for (const e of await later()) {
        const { error: e2 } = await db.from("bdr_calendar_events").update({
          starts_at: new Date(Date.parse(e.starts_at) + delta).toISOString(), ends_at: new Date(Date.parse(e.ends_at) + delta).toISOString(),
        }).eq("id", e.id);
        if (!e2) moved++;
      }
    }
    const notesChanged = f.notes.trim() && f.notes.trim() !== (m.notes || "").trim();
    const warn = (notesChanged || f.file) ? await saveToVault(clientId, m.id, `Meeting notes — ${start.toLocaleDateString()}`, notesChanged ? f.notes : "", f.file) : null;
    setBusy(false);
    if (warn) toast.error(warn); else toast.success(moved ? `Saved — and moved ${moved} later meeting${moved === 1 ? "" : "s"} in the series` : "Meeting updated");
    onDone();
  };

  const endSeries = async () => {
    const rows = await later();
    if (!rows.length) return toast("No later meetings in this series");
    setBusy(true);
    const { error } = await db.from("bdr_calendar_events").update({ attendance: "cancelled" }).in("id", rows.map((r) => r.id));
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Cancelled ${rows.length} later meeting${rows.length === 1 ? "" : "s"} — the series ends here`);
    onDone();
  };

  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inp} />
        <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className={inp} />
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={inp}>{STATUS.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select>
      </div>
      <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={3} placeholder="Meeting notes" className={`${inp} w-full`} />
      <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
        <Paperclip className="h-3.5 w-3.5" /><span>{f.file ? f.file.name : "Attach a file to this meeting's vault"}</span>
        <input type="file" className="hidden" onChange={(e) => setF({ ...f, file: e.target.files?.[0] || null })} />
      </label>
      {m.series && (
        <label className="flex items-center gap-2 text-xs text-white/70">
          <input type="checkbox" checked={f.shiftSeries} onChange={(e) => setF({ ...f, shiftSeries: e.target.checked })} />
          Recurring: move every later meeting in this series by the same amount (changes the schedule)
        </label>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {f.status !== "cancelled" && <button type="button" disabled={busy} onClick={() => setF({ ...f, status: "cancelled" })} className={`${btn} bg-white/5 text-white/70 hover:bg-white/10`}>Cancel this one</button>}
          {m.series && <button type="button" disabled={busy} onClick={endSeries} className={`${btn} bg-white/5 text-red-300/80 hover:bg-white/10`}>End the series here</button>}
        </div>
        <button type="button" disabled={busy} onClick={save} className={`${btn} bg-sky-500 text-white hover:bg-sky-400 disabled:opacity-50 inline-flex items-center gap-1.5`}>
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Save
        </button>
      </div>
      <p className="text-[11px] text-white/40">Saving notes or marking it attended shows you as the person who attended.</p>
    </div>
  );
}
