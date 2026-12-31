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
import { bookingPageTitle, safeColor, type BookingBrand } from "@/lib/bookingBrand";
import { FormRenderer } from "@/components/firm/FormFieldsEditor";
import { missingRequired } from "@/lib/firmFormFill";
import { AUDIENCE_KEY, fieldsFor, labelAnswers, type FormField } from "@/lib/firmForms";

const db = supabase as any;
interface Cal { id: string; name: string; timezone: string; availability: any; min_notice_minutes: number | null; booking_title: string | null; booking_description: string | null; firm_name: string; client_id: string }

// Dec 31 2026 (readiness dry run): calendars default to "Book a meeting". Use the firm's booking form title instead, and
// ask for a company only when the firm's form is about businesses (recruiters' hiring firms), not retail clients.
const GENERIC_TITLE = /^\s*(book a meeting|book a call)?\s*$/i;
export const bookingHeading = (calTitle?: string | null, formTitle?: string | null) =>
  calTitle && !GENERIC_TITLE.test(calTitle) ? calTitle : formTitle || calTitle || null;
export const showCompany = (fields?: { label?: string }[] | null) =>
  !fields || !fields.length || fields.some((f) => /firm name|company|business name|employer/i.test(f?.label || ""));

export default function FirmBookingPublic() {
  const { slug } = useParams();
  // Dec 30 2026 (Niko): ?kind=meeting = a plain meeting link for people who aren't leads (first/last name, phone,
  // email, notes, then the calendar). It reserves the time with firm_public_book_general and creates no lead.
  const general = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("kind") === "meeting";
  const [g, setG] = useState({ first: "", last: "", phone: "", email: "", notes: "" });
  const [cal, setCal] = useState<Cal | null | undefined>(undefined);
  const [booked, setBooked] = useState<{ start: Date; end: Date }[]>([]);
  const [slot, setSlot] = useState("");
  const [f, setF] = useState({ name: "", email: "", phone: "", company: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Dec 23 2026 (Niko): white-label page in the firm's name, owner, colors and logo (get_public_firm_branding).
  const [brand, setBrand] = useState<BookingBrand | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Dec 30 2026 (Niko): the firm's own booking questions (Forms & Booking → Booking questions) show here too.
  const [form, setForm] = useState<{ title: string; intro: string | null; fields: FormField[] } | null>(null);
  // Dec 31 2026 (Niko): two booking links from one form — ?as=firm (hiring firms) and ?as=candidate (advisors) pick the
  // path up front; the answers still carry _aud, so the lead's lane and the forms after it work the same.
  const asPath = (() => { const v = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("as") : null; return v === "firm" || v === "candidate" ? v : null; })();
  // Dec 31 2026 (Niko): a booking link for one candidate search (?as=candidate&search=<id>) names the role and city;
  // the hiring firm shows only when the search is OK to name (get_public_firm_search), and the booked lead joins that
  // search's list (firm_public_tag_search).
  const searchId = (() => { const v = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") : null; return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null; })();
  const [role, setRole] = useState<{ title: string; location: string | null; remote: boolean; hiring_firm: string | null } | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>(() => (asPath ? { [AUDIENCE_KEY]: asPath } : searchId ? { [AUDIENCE_KEY]: "candidate" } : {}));

  useEffect(() => {
    (async () => {
      const { data } = await db.rpc("get_public_firm_calendar", { _slug_or_id: decodeURIComponent(slug || "") });
      const c: Cal | null = Array.isArray(data) ? data[0] ?? null : data;
      setCal(c);
      const { data: b } = await db.rpc("get_public_firm_branding", { _slug_or_id: decodeURIComponent(slug || "") });
      if (b) setBrand(b as BookingBrand);
      if (searchId) db.rpc("get_public_firm_search", { _slug_or_id: decodeURIComponent(slug || ""), _search_id: searchId }).then(({ data: r }: any) => { if (r && r.title) setRole(r); }, () => {});
      if (!c) return;
      if (!general) db.rpc("get_public_firm_booking_form", { _slug_or_id: decodeURIComponent(slug || "") }).then(({ data: q }: any) => { if (q && Array.isArray(q.fields) && q.fields.length) setForm(q); }, () => {});
      const now = new Date();
      const { data: rows } = await db.rpc("get_public_firm_booked_slots", { _calendar_id: c.id, _from: now.toISOString(), _to: new Date(now.getTime() + 46 * 86400000).toISOString() });
      setBooked((rows || []).map((r: any) => ({ start: new Date(r._starts_at), end: new Date(r._ends_at) })));
    })();
  }, [slug]);

  useEffect(() => {
    if (!cal) return;
    const t = bookingPageTitle(brand?.firm_name || cal.firm_name, brand?.owner_name || null);
    document.title = t;
    if (brand?.favicon || brand?.logo) {
      let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
      link.href = (brand.favicon || brand.logo)!;
    }
    const desc = document.querySelector<HTMLMetaElement>("meta[name='description']");
    if (desc) desc.content = `Book a time with ${brand?.owner_name || cal.name} at ${brand?.firm_name || cal.firm_name}.`;
  }, [cal, brand]);
  const color = safeColor(brand?.color) || "hsl(211,96%,56%)";

  const slots = useMemo(() => {
    if (!cal) return [];
    // A calendar nobody has set up yet is open 24/7 by default; offer weekday business hours instead.
    const a = cal.availability || {};
    const untouched = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].every((d) => a[d]?.enabled !== false && (a[d]?.start ?? "00:00") === "00:00" && (a[d]?.end ?? "23:59") === "23:59");
    const rows = untouched ? [] : weeklyMapToRows(a);
    return computeAvailableSlots(rows.length ? rows : weeklyMapToRows({ mon: { start: "09:00", end: "17:00" }, tue: { start: "09:00", end: "17:00" }, wed: { start: "09:00", end: "17:00" }, thu: { start: "09:00", end: "17:00" }, fri: { start: "09:00", end: "17:00" } } as any), {
      durationMinutes: 60, slotIntervalMinutes: 30, minNoticeMinutes: cal.min_notice_minutes ?? DEFAULT_MIN_NOTICE_MINUTES,
      daysAhead: 45, timeZone: cal.timezone || "America/Los_Angeles", skipUsHolidays: true, booked, daysOff: daysOffOf(a),
    }).map((d) => ({ date: d, label: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) }));
  }, [cal, booked]);

  const bookGeneral = async () => {
    setErr(""); setBusy(true);
    const { error } = await db.rpc("firm_public_book_general", { _slug_or_id: decodeURIComponent(slug || ""), _starts_at: slot, _first: g.first, _last: g.last, _email: g.email, _phone: g.phone, _notes: g.notes });
    setBusy(false);
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "")); return; }
    setDone(new Date(slot).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }));
  };

  const book = async () => {
    setErr("");
    const miss = form ? missingRequired(form.fields, answers) : [];
    if (miss.length) { setErr(`Please answer: ${miss.map((m) => m.label).join(", ")}`); return; }
    setBusy(true);
    const notesQ = form ? fieldsFor(form.fields, answers[AUDIENCE_KEY]).find((x) => /^additional notes/i.test(x.label)) : undefined;
    const notes = [f.notes, notesQ ? String(answers[notesQ.id] || "") : ""].filter((t) => t.trim()).join("\n");
    const { data: eventId, error } = await db.rpc("firm_public_book", { _slug_or_id: decodeURIComponent(slug || ""), _starts_at: slot, _name: f.name, _email: f.email, _phone: f.phone, _company: f.company, _notes: notes });
    if (!error && form && eventId) {
      const labeled = labelAnswers(form.fields, answers);
      if (Object.keys(labeled).length) await db.rpc("firm_public_book_answers", { _event_id: eventId, _answers: labeled }).then(() => {}, () => {});
    }
    if (!error && eventId && searchId) await db.rpc("firm_public_tag_search", { _event_id: eventId, _search_id: searchId }).then(() => {}, () => {});
    setBusy(false);
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "")); return; }
    setDone(new Date(slot).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }));
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-[#0f1115] px-4 py-10 text-white">
      <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <div className="h-1.5" style={{ background: color }} />
        <div className="p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );

  if (cal === undefined) return shell(<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/50" /></div>);
  if (!cal) return shell(<p className="text-center text-white/70">This booking link isn't active. Please contact the firm directly.</p>);
  if (done) return shell(
    <div className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15"><Check className="h-6 w-6 text-emerald-300" /></div>
      <p className="mt-4 text-lg font-bold">You're booked</p>
      <p className="mt-1 text-sm text-white/70">{done} with {brand?.owner_name || cal.name} at {brand?.firm_name || cal.firm_name}.</p>
      {brand?.confirmation && <p className="mt-3 text-sm text-white/60">{brand.confirmation}</p>}
    </div>,
  );

  const header = (
    <div className="flex items-center gap-3">
      {brand?.logo && <img src={brand.logo} alt={brand.firm_name || cal.firm_name} className="h-10 max-w-[160px] object-contain" />}
      <p className="text-xs font-semibold uppercase tracking-widest" style={{ color }}>{bookingPageTitle(brand?.firm_name || cal.firm_name, brand?.owner_name || null)}</p>
    </div>
  );
  if (general) return shell(
    <>
      {header}
      <h1 className="mt-4 flex items-center gap-2 text-2xl font-bold"><CalIcon className="h-5 w-5" style={{ color }} />Book a meeting with {brand?.owner_name || cal.name}</h1>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div><Label className="text-white/70">First name</Label><Input value={g.first} onChange={(e) => setG({ ...g, first: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Last name</Label><Input value={g.last} onChange={(e) => setG({ ...g, last: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Phone number</Label><Input type="tel" value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Email</Label><Input type="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div className="sm:col-span-2"><Label className="text-white/70">Additional notes (optional)</Label><textarea rows={3} value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} className="w-full rounded-md border px-3 py-2 text-sm mt-1 border-white/15 bg-transparent text-white" /></div>
      </div>
      <div className="mt-6">
        {slots.length ? <BookingSlotPicker layout="calendar" slots={slots} selectedSlot={slot} onSelectSlot={setSlot} /> : <p className="text-sm text-white/60">No open times in the next six weeks. Please contact us directly.</p>}
      </div>
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      <Button onClick={bookGeneral} disabled={busy || !slot || !g.first.trim() || !g.last.trim() || !g.email.trim() || !g.phone.trim()} className="mt-5 w-full text-white hover:opacity-90" style={{ background: color }}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Book this time"}
      </Button>
    </>,
  );

  return shell(
    <>
      <div className="flex items-center gap-3">
        {brand?.logo && <img src={brand.logo} alt={brand.firm_name || cal.firm_name} className="h-10 max-w-[160px] object-contain" />}
        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color }}>{bookingPageTitle(brand?.firm_name || cal.firm_name, brand?.owner_name || null)}</p>
      </div>
      <div className="mt-4 flex items-start gap-3">
        {brand?.headshot && <img src={brand.headshot} alt={brand.owner_name || ""} className="h-14 w-14 shrink-0 rounded-full object-cover" />}
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold"><CalIcon className="h-5 w-5" style={{ color }} />{brand?.title || bookingHeading(cal.booking_title, form?.title) || `Meet with ${brand?.owner_name || cal.name}`}</h1>
          {brand?.credentials && <p className="mt-0.5 text-xs text-white/55">{brand.credentials}</p>}
        </div>
      </div>
      {/* Dec 31 2026 (Niko): a path link (?as=firm / ?as=candidate) speaks only to that reader. */}
      {role && <p className="mt-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/85">About the role: <span className="font-semibold">{role.title}</span>{role.hiring_firm ? ` at ${role.hiring_firm}` : ""}{role.location ? ` · ${role.location}` : ""}{role.remote ? " · remote OK" : ""}</p>}
      {asPath || searchId ? <p className="mt-2 text-sm text-white/60">{asPath === "firm" && !searchId ? "For firms hiring an advisor. Pick a time, answer a few quick questions about the seat, and we'll come prepared." : "For advisors thinking about a move. Confidential: pick a time, answer a few quick questions, and we'll come prepared."}</p>
        : (brand?.subtitle || cal.booking_description) && <p className="mt-2 text-sm text-white/60">{brand?.subtitle || cal.booking_description}</p>}
      {brand?.bullets && <ul className="mt-3 space-y-1 text-sm text-white/70">{brand.bullets.split("\n").map((b) => b.trim()).filter(Boolean).filter((b) => !(asPath === "firm" && /^advisors?:/i.test(b)) && !(asPath === "candidate" && /^firms?:/i.test(b))).map((b) => <li key={b} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color }} />{b}</li>)}</ul>}
      <div className="mt-6">
        {slots.length ? <BookingSlotPicker layout="calendar" slots={slots} selectedSlot={slot} onSelectSlot={setSlot} /> : <p className="text-sm text-white/60">No open times in the next six weeks. Please contact the firm directly.</p>}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div><Label className="text-white/70">Name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        <div><Label className="text-white/70">Phone</Label><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>
        {showCompany(form?.fields) && <div><Label className="text-white/70">Company (optional)</Label><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>}
        {/* The booking questions' own "Additional notes" replaces this box when the form has one. */}
        {!(form && fieldsFor(form.fields, answers[AUDIENCE_KEY]).some((x) => /^additional notes/i.test(x.label))) && <div className="sm:col-span-2"><Label className="text-white/70">Anything we should know? (optional)</Label><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="mt-1 border-white/15 bg-transparent text-white" /></div>}
      </div>
      {form && (
        <div className="mt-6 rounded-xl bg-white p-5 text-slate-900">
          {asPath ? <p className="text-base font-bold">{asPath === "firm" ? "About the seat" : "About you (kept confidential)"}</p>
            : !(brand?.title) && bookingHeading(cal.booking_title, form.title) === form.title ? null : <p className="text-base font-bold">{form.title}</p>}
          {asPath ? <p className="mt-1 text-sm text-slate-600">{asPath === "firm" ? "A few quick questions so the call is about your opening from the first minute." : "A few quick questions so the call is about your next move. We never contact your firm."}</p>
            : form.intro && <p className="mt-1 text-sm text-slate-600">{form.intro}</p>}
          <div className="mt-4"><FormRenderer fields={form.fields} answers={answers} lockAudience={!!asPath || !!searchId} onAnswer={(id, v) => setAnswers((x) => ({ ...x, [id]: v }))} /></div>
        </div>
      )}
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      <Button onClick={book} disabled={busy || !slot || !f.name.trim() || !f.email.trim() || !f.phone.trim()} className="mt-5 w-full text-white hover:opacity-90" style={{ background: color }}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Book this time"}
      </Button>
      <p className="mt-3 text-center text-[11px] text-white/40">By booking you agree {brand?.firm_name || cal.firm_name} may contact you about this meeting.</p>
    </>,
  );
}
