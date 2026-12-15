import { useCallback, useEffect, useMemo, useState } from "react";
import { Phone, ShieldAlert, ShieldCheck, SkipForward, CalendarPlus, BookOpen, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useActingUser } from "@/pages/rep/repContext";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, inputCls, NotReady, Empty } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { canDial, normalizePhone, OUTCOMES } from "@/lib/firmDialRules";
import { usePlaybook } from "./firmPlaybookHook";
import { findPlay, fill } from "@/lib/firmPlaybook";
import { Blanks } from "@/components/firm/PlaybookEditor";

interface Lead { id: string; business_name: string; contact_name: string | null; title: string | null; phone: string | null; phone_normalized: string | null; email: string | null; address: string | null; city: string | null; state: string | null; source: string; status: string; attempts: number; last_called_at: string | null; callback_at: string | null; is_business: boolean; medicare_flag: boolean; consent_source: string | null; dnc_checked_at: string | null; assigned_to: string | null; data: any }
const TONE: Record<string, string> = { sky: "bg-sky-600 hover:bg-sky-700", slate: "bg-white/10 hover:bg-white/20", amber: "bg-amber-600 hover:bg-amber-700", emerald: "bg-emerald-600 hover:bg-emerald-700", rose: "bg-rose-700 hover:bg-rose-800" };

export default function FirmDialer() {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const acting = useActingUser();
  const me = acting.id;
  const [queue, setQueue] = useState<Lead[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [dnc, setDnc] = useState<Set<string>>(new Set());
  const [recent, setRecent] = useState<Record<string, number>>({});
  const [idx, setIdx] = useState(0);
  const [notes, setNotes] = useState("");
  const [objection, setObjection] = useState("");
  const [cb, setCb] = useState("");
  const [book, setBook] = useState<{ kind: string; at: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [session, setSession] = useState<{ start: number; dials: number; talks: number; booked: number }>(() => ({ start: Date.now(), dials: 0, talks: 0, booked: 0 }));
  const [lastDone, setLastDone] = useState<{ outcome: string; name: string; first: string; at?: string } | null>(null);
  const objections = useFirmTemplate(firm.id, firm.firm_type, "objections").items;
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const meetingTypes = useFirmTemplate(firm.id, firm.firm_type, "meeting_types").items;
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;

  const load = useCallback(async () => {
    const base = db.from("firm_lead_pool").select("*").eq("client_id", firm.id).in("status", ["new", "working", "callback"]);
    // A salesman dials their own list (claimed in Lead Organization); the firm admin view dials the shared pool.
    const { data, error } = await (acting.rep ? base.eq("assigned_to", me) : base.or(`assigned_to.is.null,assigned_to.eq.${me},last_called_at.lt.${new Date(Date.now() - 14 * 86400000).toISOString()}`)).limit(500); // untouched 14+ days = back in the pool
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    const now = Date.now();
    const rank = (l: Lead) => l.status === "callback" ? (l.callback_at && new Date(l.callback_at).getTime() <= now ? 0 : 3) : l.status === "new" ? 1 : 2;
    const sorted = (data || []).sort((a: Lead, b: Lead) => rank(a) - rank(b) || (a.last_called_at || "").localeCompare(b.last_called_at || ""));
    setQueue(sorted); setIdx(0);
    const [{ data: d }, { data: c }] = await Promise.all([
      db.from("firm_dnc").select("phone_normalized").eq("client_id", firm.id),
      db.from("firm_calls").select("lead_id").eq("client_id", firm.id).gte("called_at", new Date(now - 86400000).toISOString()).limit(5000),
    ]);
    setDnc(new Set((d || []).map((x: any) => x.phone_normalized)));
    setRecent((c || []).reduce((a: Record<string, number>, x: any) => (x.lead_id ? { ...a, [x.lead_id]: (a[x.lead_id] || 0) + 1 } : a), {}));
  }, [firm.id, me, acting.rep]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me) load(); }, [load, me]);

  const lead = queue?.[idx];
  const check = useMemo(() => lead ? canDial({
    phone: lead.phone, state: lead.state, isBusiness: lead.is_business, medicare: lead.medicare_flag, onFirmDnc: dnc.has(normalizePhone(lead.phone)),
    dncCheckedAt: lead.dnc_checked_at, callsLast24h: recent[lead.id] || 0, consentSource: lead.consent_source,
  }) : null, [lead, dnc, recent]);

  const myName = acting.rep?.name || (user?.user_metadata?.full_name as string) || (user?.email || "").split("@")[0];
  const vals = { ...pb.profile, "Prospect name": (lead?.contact_name || "").split(" ")[0], "Your name": myName.split(" ")[0] };
  const play = objection ? findPlay(pb, objection) : null;
  const chips = [...new Set([...pb.objections.map((o) => o.objection), ...objections].filter(Boolean))];
  if (missing) return <><PageHeader title="Dialer" /><NotReady /></>;
  const next = () => { setNotes(""); setObjection(""); setCb(""); setBook(null); setIdx((i) => i + 1); };
  const patchLead = async (patch: Partial<Lead>) => {
    if (!lead) return;
    await db.from("firm_lead_pool").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", lead.id);
    setQueue((q) => q && q.map((x) => (x.id === lead.id ? { ...x, ...patch } : x)));
  };

  const log = async (outcome: string) => {
    if (!lead) return;
    if (acting.readOnly) return toast.info("Preview only: the salesman logs calls from their own account.");
    if (outcome === "callback" && !cb) return toast.error("Pick a callback time");
    if (outcome === "booked" && !(book?.kind && book.at)) return setBook({ kind: book?.kind || meetingTypes[0] || "Intro call", at: book?.at || "" });
    setSaving(true);
    try {
      let householdId: string | null = null;
      if (outcome === "booked" && book) {
        const { data: hh, error: he } = await db.from("firm_households").insert({
          client_id: firm.id, name: lead.business_name, kind: lead.is_business ? "business" : "household", status: "prospect", stage: stages[1] || stages[0],
          primary_phone: lead.phone, primary_email: lead.email, city: lead.city, state: lead.state, source: `Dialer · ${lead.source}`, last_contact_at: new Date().toISOString(), created_by: me, advisor_user_id: me,
        }).select("id").single();
        if (he) throw he;
        householdId = hh.id;
        const { error: me1 } = await db.from("firm_meetings").insert({ client_id: firm.id, household_id: hh.id, lead_id: lead.id, rep_id: me, kind: book.kind, starts_at: new Date(book.at).toISOString() });
        if (me1) throw me1;
      }
      const { error } = await db.from("firm_calls").insert({ client_id: firm.id, lead_id: lead.id, household_id: householdId, rep_id: me, phone: lead.phone, outcome, objection: objection || null, notes: notes || null });
      if (error) throw error;
      if (outcome === "do_not_call" && lead.phone) await db.from("firm_dnc").insert({ client_id: firm.id, phone_normalized: normalizePhone(lead.phone), reason: "Asked during call", added_by: me });
      const status = OUTCOMES.find((o) => o.k === outcome)!.status;
      await db.from("firm_lead_pool").update({
        status, attempts: lead.attempts + 1, last_called_at: new Date().toISOString(), assigned_to: me, callback_at: outcome === "callback" ? new Date(cb).toISOString() : null,
        household_id: householdId, updated_at: new Date().toISOString(),
      }).eq("id", lead.id);
      setRecent((r) => ({ ...r, [lead.id]: (r[lead.id] || 0) + 1 }));
      setSession((x) => ({ ...x, dials: x.dials + 1, talks: x.talks + (["talked", "callback", "booked", "not_interested"].includes(outcome) ? 1 : 0), booked: x.booked + (outcome === "booked" ? 1 : 0) }));
      setLastDone({ outcome, name: lead.business_name, first: (lead.contact_name || "").split(" ")[0], at: outcome === "booked" ? book?.at : outcome === "callback" ? cb : undefined });
      toast.success(OUTCOMES.find((o) => o.k === outcome)!.l);
      next();
    } catch (e: any) { toast.error(e.message || "Couldn't save"); } finally { setSaving(false); }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Dialer" sub="Your queue: callbacks due first, then new leads. Every call is checked against calling rules before you dial.">
        <span className="self-center text-xs text-white/50">{queue ? `${Math.max(0, queue.length - idx)} in queue` : ""}</span>
        <span className="self-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-white/70" title="This dialing session">
          Session: <b className="text-white">{session.dials}</b> dials · <b className="text-white">{session.talks}</b> talks · <b className="text-emerald-300">{session.booked}</b> booked · {Math.max(1, Math.round((Date.now() - session.start) / 60000))} min
        </span>
      </PageHeader>
      {queue === null ? <p className="text-sm text-white/40">Loading…</p> : !lead ? (
        <Empty title="Queue is empty" body={acting.rep ? "Tap Fill my list in Lead Organization (your list also refills every weeknight), or check back when callbacks come due." : "Pull more leads in Lead Finder, or check back when callbacks come due."} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <div className={`${card} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xl font-bold text-white">{lead.business_name}</p>
                  <p className="text-sm text-white/55">{[lead.contact_name, lead.title].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-white/40 mt-1">{[lead.address, lead.city, lead.state].filter(Boolean).join(", ")} · {lead.source.toUpperCase()} · {lead.attempts} attempts</p>
                  {lead.status === "callback" && lead.callback_at && <p className="mt-1 flex items-center gap-1 text-xs text-amber-300"><Clock className="h-3 w-3" /> Callback {new Date(lead.callback_at).toLocaleString()}</p>}
                </div>
                <a href={check?.ok && lead.phone ? `tel:${normalizePhone(lead.phone)}` : undefined} onClick={(e) => { if (!check?.ok) e.preventDefault(); }}
                  className={`flex items-center gap-2 rounded-xl px-5 py-3 text-base font-bold text-white ${check?.ok ? "bg-emerald-600 hover:bg-emerald-700" : "bg-white/10 text-white/40 cursor-not-allowed"}`}>
                  <Phone className="h-5 w-5" /> {lead.phone || "No phone"}
                </a>
              </div>
              <div className={`mt-4 rounded-xl border p-3 ${check?.ok ? "border-emerald-500/30 bg-emerald-500/[0.06]" : "border-rose-500/30 bg-rose-500/[0.06]"}`}>
                <p className={`flex items-center gap-1.5 text-xs font-semibold ${check?.ok ? "text-emerald-300" : "text-rose-300"}`}>{check?.ok ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />} {check?.ok ? `OK to call · ${check.window}` : "Don't call yet"}</p>
                {!check?.ok && <ul className="mt-1 space-y-0.5">{check?.reasons.map((r) => <li key={r} className="text-[11px] text-rose-200/80">• {r}</li>)}</ul>}
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-white/55">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={lead.is_business} onChange={(e) => patchLead({ is_business: e.target.checked })} /> Business line</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={lead.medicare_flag} onChange={(e) => patchLead({ medicare_flag: e.target.checked })} /> Medicare-eligible</label>
                  {!lead.is_business && !lead.consent_source && <button className="underline" onClick={() => patchLead({ dnc_checked_at: new Date().toISOString().slice(0, 10) })}>I checked the national registry today</button>}
                </div>
              </div>
            </div>
            <div className={`${card} p-5`}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Objection raised (optional)</p>
              <div className="flex flex-wrap gap-1.5">
                {chips.map((o) => <button key={o} onClick={() => setObjection(objection === o ? "" : o)} className={`rounded-full border px-2.5 py-1 text-[11px] ${objection === o ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.18)] text-white" : "border-white/10 text-white/60"}`}>{o}</button>)}
              </div>
              {play && (
                <div className="mt-3 rounded-lg border border-sky-500/25 bg-sky-500/[0.07] px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200/70">Your answer</p>
                  <p className="mt-1 text-[13px] leading-5 text-white/90"><Blanks text={play.response} values={vals} preview /></p>
                  {play.followup && <p className="mt-1 text-[13px] leading-5 text-sky-200">→ <Blanks text={play.followup} values={vals} preview /></p>}
                </div>
              )}
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Notes" className={`mt-3 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="text-[11px] text-white/50">Callback time<Input type="datetime-local" value={cb} onChange={(e) => setCb(e.target.value)} className={`mt-1 ${inputCls}`} /></label>
                {book && (
                  <div className="text-[11px] text-white/50">Meeting
                    <div className="mt-1 flex gap-2">
                      <select value={book.kind} onChange={(e) => setBook({ ...book, kind: e.target.value })} className={`rounded-md border px-2 text-xs ${inputCls}`}>{meetingTypes.map((m) => <option key={m} className="bg-[hsl(220,35%,12%)]">{m}</option>)}</select>
                      <Input type="datetime-local" value={book.at} onChange={(e) => setBook({ ...book, at: e.target.value })} className={inputCls} />
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {OUTCOMES.map((o) => (
                  <button key={o.k} disabled={saving} onClick={() => log(o.k)} className={`rounded-lg px-3 py-2.5 text-xs font-semibold text-white ${TONE[o.tone]} disabled:opacity-50`}>
                    {o.k === "booked" && <CalendarPlus className="inline h-3.5 w-3.5 mr-1" />}{o.k === "booked" && book ? "Confirm booking" : o.l}
                  </button>
                ))}
              </div>
              <Button variant="ghost" size="sm" className="mt-2 text-white/50" onClick={next}><SkipForward className="h-3.5 w-3.5 mr-1" /> Skip</Button>
            </div>
          </div>
          <div className="space-y-4 h-fit">
          {lastDone && (() => {
            const want = lastDone.outcome === "booked" ? ["confirm", "confirm-text"] : lastDone.outcome === "callback" ? ["callback"] : ["no_answer", "voicemail"].includes(lastDone.outcome) ? ["no-answer"] : [];
            const msgs = pb.messages.filter((m) => want.includes(m.k));
            if (!msgs.length) return null;
            const d = lastDone.at ? new Date(lastDone.at) : null;
            const v = { ...vals, "Prospect name": lastDone.first, day: d ? d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }) : "", time: d ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "" };
            return (
              <div className={`${card} p-4`}>
                <div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider text-white/60">Follow up · {lastDone.name}</p><button onClick={() => setLastDone(null)} className="text-[11px] text-white/40 hover:text-white">Dismiss</button></div>
                {msgs.map((m) => { const text = fill(m.text, v); const subj = m.subject ? fill(m.subject, v) : ""; return (
                  <div key={m.k} className="mb-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                    <div className="flex items-center justify-between"><p className="text-[12px] font-semibold text-white/85">{m.label}</p>
                      <button onClick={() => { navigator.clipboard?.writeText(subj ? `Subject: ${subj}\n\n${text}` : text); toast.success("Copied"); }} className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/75">Copy</button></div>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[12px] text-white/60">{text}</p>
                  </div>
                ); })}
                <p className="text-[10px] text-white/35">Texts only if they agreed to texts.</p>
              </div>
            );
          })()}
          <div className={`${card} p-5`}>
            <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><BookOpen className="h-3.5 w-3.5" /> Call script</p>
            <ol className="space-y-3">{pb.steps.filter((x) => lead?.is_business || x.k !== "gatekeeper").map((x, i) => (
              <li key={i}><p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{x.label}</p><p className="text-[13px] leading-5 text-white/80"><Blanks text={x.text} values={vals} preview /></p></li>
            ))}</ol>
            <p className="mt-3 text-[10px] text-white/30">Amber = blank not filled in yet (Templates → Sales playbook).</p>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
