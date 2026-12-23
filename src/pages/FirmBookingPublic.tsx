// Public booking page for a firm salesperson's calendar (Dec 16 2026): /meet/<slug or calendar id>.
// Reads the firm's calendar and busy times through locked-down functions and books with firm_public_book, which
// files the lead and the first meeting on the firm's own tables. NewLight's own links stay at /sales/book/<slug>.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Calendar as CalIcon, Check, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookingSlotPicker } from "@/components/BookingSlotPicker";
import { computeAvailableSlots, daysOffOf, weeklyMapToRows, DEFAULT_MIN_NOTICE_MINUTES } from "@/lib/availabilitySlots";

const db = supabase as any;
interface Cal { id: string; name: string; timezone: string; availability: any; min_notice_minutes: number | null; booking_title: string | null; booking_description: string | null; firm_name: string; client_id: string }

export default function FirmBookingPublic() {
  const { slug } = useParams();
  const [cal, setCal] = useState<Cal | null | undefined>(undefined);
  const [booked, setBooked] = useState<{ start: Date; end: Date }[]>([]);
  const [slot, setSlot] = useState("");
  const [f, setF] = useState({ name: "", email: "", phone: "", company: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await db.rpc("get_public_firm_calendar", { _slug_or_id: decodeURIComponent(slug || "") });
      const c: Cal | null = Array.isArray(data) ? data[0] ?? null : data;
      setCal(c);
      if (!c) return;
      const now = new Date();
      const { data: rows } = await db.rpc("get_public_firm_booked_slots", { _calendar_id: c.id, _from: now.toISOString(), _to: new Date(now.getTime() + 15 * 86400000).toISOString() });
      setBooked((rows || []).map((r: any) => ({ start: new Date(r._starts_at), end: new Date(r._ends_at) })));
    })();
  }, [slug]);

  const slots = useMemo(() => {
    if (!cal) return [];
    // A calendar nobody has set up yet is open 24/7 by default; offer weekday business hours instead.
    const a = cal.availability || {};
    const untouched = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].every((d) => a[d]?.enabled !== false && (a[d]?.start ?? "00:00") === "00:00" && (a[d]?.end ?? "23:59") === "23:59");
    const rows = untouched ? [] : weeklyMapToRows(a);
    return computeAvailableSlots(rows.length ? rows : weeklyMapToRows({ mon: { start: "09:00", end: "17:00" }, tue: { start: "09:00", end: "17:00" }, wed: { start: "09:00", end: "17:00" }, thu: { start: "09:00", end: "17:00" }, fri: { start: "09:00", end: "17:00" } } as any), {
      durationMinutes: 60, slotIntervalMinutes: 30, minNoticeMinutes: cal.min_notice_minutes ?? DEFAULT_MIN_NOTICE_MINUTES,
      daysAhead: 14, timeZone: cal.timezone || "America/Los_Angeles", skipUsHolidays: true, booked, daysOff: daysOffOf(a),
    }).map((d) => ({ date: d, label: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) }));
  }, [cal, booked]);

  const book = async () => {
    setErr(""); setBusy(true);
    const { error } = await db.rpc("firm_public_book", { _slug_or_id: decodeURIComponent(slug || ""), _starts_at: slot, _name: f.name, _email: f.email, _phone: f.phone, _company: f.company, _notes: f.notes });
    setBusy(false);
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "")); return; }
    setDone(new Date(slot).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }));
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-[hsl(220,40%,6%)] px-4 py-10 text-white">
      <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">{children}</div>
    </div>
  );

  if (cal === undefined) return shell(<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/50" /></div>);
  if (!cal) return shell(<p className="text-center text-white/70">This booking link isn't active. Please contact the firm directly.</p>);
  if (done) return shell(
    <div className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15"><Check className="h-6 w-6 text-emerald-300" /></div>
      <p className="mt-4 text-lg font-bold">You're booked</p>
      <p className="mt-1 text-sm text-white/70">{done} with {cal.name} at {cal.firm_name}.</p>
    </div>,
  );

  return shell(
    <>
      <p className="text-xs font-semibold uppercase tracking-widest text-sky-300/80">{cal.firm_name}</p>
      <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold"><CalIcon className="h-5 w-5 text-sky-300" />{cal.booking_title || `Meet with ${cal.name}`}</h1>
      {cal.booking_description && <p className="mt-2 text-sm text-white/60">{cal.booking_description}</p>}
      <div className="mt-6">
        {slots.length ? <BookingSlotPicker slots={slots} selectedSlot={slot} onSelectSlot={setSlot} /> : <p className="text-sm text-white/60">No open times in the next two weeks. Please contact the firm directly.</p>}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div><Label className="text-white/70">Name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Phone</Label><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Company (optional)</Label><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div className="sm:col-span-2"><Label className="text-white/70">Anything we should know? (optional)</Label><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
      </div>
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      <Button onClick={book} disabled={busy || !slot || !f.name.trim() || !f.email.trim() || !f.phone.trim()} className="mt-5 w-full bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Book this time"}
      </Button>
      <p className="mt-3 text-center text-[11px] text-white/40">By booking you agree {cal.firm_name} may contact you about this meeting.</p>
    </>,
  );
}
