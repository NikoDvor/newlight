// The salesperson fills one of the firm's forms for a lead (Dec 23 2026, Niko: salesmen fill forms; prospects never
// get them). Discovery, onboarding and the Medicare Scope of Appointment. Saved as a firm_form_submissions row with
// who filled it and how the person agreed; a saved SOA ticks "Scope of Appointment signed" in the close records.
// Rules in src/lib/firmFormFill.ts.
import { formMove } from "@/lib/recruiterLists";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { AUDIENCE_KEY, carryAnswers, fieldsFor, hasAudiences, labelAnswers, type FormField } from "@/lib/firmForms";
import { leadAnswers } from "@/lib/formAutofill";
import { signalDetail } from "@/lib/signalDetail";
import { FILL_METHODS, missingRequired, soaProblems, type FillMethod } from "@/lib/firmFormFill";
import { tickStep } from "@/lib/firmCloseSteps";

const db = supabase as any;
interface F { id: string; kind: string; title: string; fields: FormField[] }

export default function FirmFillForm({ leadId, name, email, phone, hideTrigger, open: openProp, onOpenChange, startKind }: { leadId: string; name?: string | null; email?: string | null; phone?: string | null; hideTrigger?: boolean; open?: boolean; onOpenChange?: (o: boolean) => void; startKind?: string }) {
  const scope = getAccountScope();
  // Dec 30 2026 (Niko): the calendar's and Dialer's Forms menu opens this same dialog (controlled, no button).
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (o: boolean) => { setOpenState(o); onOpenChange?.(o); };
  const [forms, setForms] = useState<F[]>([]);
  const [form, setForm] = useState<F | null>(null);
  const [a, setA] = useState<Record<string, any>>({});
  const [method, setMethod] = useState<FillMethod | null>(null);
  const [rec, setRec] = useState("");
  const [agreedAt, setAgreedAt] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Dec 30 2026 (Mike meeting): the booking questions are filled here too when he books from a call.
    const ORDER = ["booking", "discovery", "candidate_intake", "onboarding", "candidate_onboarding", "soa"];
    db.from("firm_forms").select("id, kind, title, fields").eq("active", true)
      .then(({ data }: any) => setForms(((data || []) as F[]).sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind))), () => {});
  }, [open]);
  if (!scope) return null;

  // Dec 30 2026 (Niko + Mike meeting): answers from this lead's earlier forms (booking → intake → setup) and what the
  // cold-outreach data already knows (role, why it's open, when the last person left, firm facts) are filled in.
  const pick = async (f: F) => {
    setForm(f); setA({}); setMethod(null); setRec(""); setAgreedAt(new Date().toISOString().slice(0, 16));
    const [{ data }, { data: lead }] = await Promise.all([
      db.from("firm_form_submissions").select("answers, created_at").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(20),
      db.from("nl_bdr_leads").select("business_name, owner_name, city, state, signal_lane, signal_pool_id, why_now, search_id").eq("id", leadId).maybeSingle(),
    ]);
    const earlier = ((data || []) as { answers: any }[]).filter((x) => x.answers && typeof x.answers === "object");
    let facts: Record<string, { q: string; a: unknown }> = {};
    if (lead) {
      const pool = lead.signal_pool_id ? (await db.from("firm_lead_pool").select("data, signals").eq("id", lead.signal_pool_id).maybeSingle()).data : null;
      // Dec 31 2026: the candidate search the lead came from (role, city, hiring firm) fills the advisor forms too.
      const search = lead.search_id ? (await db.from("firm_searches").select("title, location, remote, hiring_firm").eq("id", lead.search_id).maybeSingle()).data : null;
      facts = leadAnswers(lead, pool ? signalDetail(pool.data) : null, Array.isArray(pool?.signals) ? pool.signals : [], search);
    }
    const carried: Record<string, unknown> = carryAnswers(f.fields || [], [...earlier, { answers: facts }]);
    if (hasAudiences(f.fields || [])) carried[AUDIENCE_KEY] = lead?.signal_lane === "candidate" ? "candidate" : "firm";
    const n = Object.keys(carried).filter((k) => k !== AUDIENCE_KEY).length;
    setA(carried);
    if (n) toast({ title: `${n} answers filled in from the lead and earlier forms`, description: "Check them and change anything that's different." });
  };
  // Opened for one form (the Forms menu or the step-by-step wizard): go straight to it.
  useEffect(() => {
    if (!open || !startKind || form) return;
    const f = forms.find((x) => x.kind === startKind);
    if (f) pick(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startKind, forms]);
  const set = (id: string, v: unknown) => setA((x) => ({ ...x, [id]: v }));

  const save = async () => {
    if (!form) return;
    const miss = missingRequired(form.fields || [], a);
    if (miss.length) { toast({ title: "Fill the required questions", description: miss.map((m) => m.label).join(", "), variant: "destructive" }); return; }
    const soa = form.kind === "soa";
    let meetingAt: string | null = null;
    if (soa) {
      const { data: m } = await db.from("bdr_calendar_events").select("starts_at").eq("lead_id", leadId).gte("starts_at", new Date(Date.now() - 3 * 3600000).toISOString()).not("attendance", "in", "(cancelled,rescheduled)").order("starts_at").limit(1);
      meetingAt = m?.[0]?.starts_at || null;
      const probs = soaProblems({ method, recordingRef: rec, agreedAt: agreedAt ? new Date(agreedAt).toISOString() : null, meetingAt });
      if (probs.length) { toast({ title: "Not saved yet", description: probs.join(" · "), variant: "destructive" }); return; }
    } else if (!method) { toast({ title: "Pick how you filled it", variant: "destructive" }); return; }
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_form_submissions").insert({
      client_id: scope.clientId, form_id: form.id, lead_id: leadId, contact_name: name || null, email: email || null, phone: phone || null,
      answers: labelAnswers(form.fields || [], a), filled_by: u.user?.id || null, fill_method: method, recording_ref: rec.trim() || null, agreed_at: agreedAt ? new Date(agreedAt).toISOString() : null,
    });
    // Dec 30 2026 (Niko): recruiter forms move the lead (src/lib/recruiterLists.ts formMove): Job intake → Hot for a
    // hiring firm, Advisor intake / OK to share → Hot for a candidate. Never backwards, never off Won.
    if (!error && scope.firmType === "recruiter") {
      const [{ data: t }, { data: l }] = await Promise.all([
        db.from("firm_templates").select("content").eq("kind", "pipeline_stages").maybeSingle(),
        db.from("nl_bdr_leads").select("firm_step, pipeline_stage, signal_lane").eq("id", leadId).maybeSingle(),
      ]);
      const move = l ? formMove(form.kind, l, Array.isArray(t?.content) ? t.content : []) : null;
      if (move) await db.from("nl_bdr_leads").update(move).eq("id", leadId);
    }
    if (!error && soa) {
      const { data: l } = await db.from("nl_bdr_leads").select("close_record").eq("id", leadId).maybeSingle();
      await db.from("nl_bdr_leads").update({ close_product: "medicare", close_record: tickStep(l?.close_record, "soa_signed", true, u.user?.id || null, new Date(agreedAt).toISOString(), `${method}${rec ? ` · ${rec}` : ""}`) }).eq("id", leadId);
    }
    setBusy(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${form.title} saved` }); setOpen(false); setForm(null);
  };

  const input = "w-full rounded-md border bg-transparent px-2 py-1.5 text-sm";
  const field = (f: FormField) => {
    if (f.type === "heading") return <p key={f.id} className="pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{f.label}</p>;
    const v = a[f.id];
    const label = <span className="text-xs">{f.label}{f.required ? " *" : ""}</span>;
    if (f.type === "textarea") return <label key={f.id} className="block">{label}<textarea className={input} rows={3} value={v || ""} onChange={(e) => set(f.id, e.target.value)} /></label>;
    if (f.type === "select") return <label key={f.id} className="block">{label}<select className={input} value={v || ""} onChange={(e) => set(f.id, e.target.value)}><option value="">—</option>{(f.options || []).map((o) => <option key={o}>{o}</option>)}</select></label>;
    if (f.type === "multiselect") return (
      <div key={f.id}>{label}<div className="mt-1 space-y-1">{(f.options || []).map((o) => {
        const on = Array.isArray(v) && v.includes(o);
        return <label key={o} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={on} onChange={() => set(f.id, on ? v.filter((x: string) => x !== o) : [...(v || []), o])} />{o}</label>;
      })}</div></div>
    );
    if (f.type === "yesno") return <label key={f.id} className="block">{label}<select className={input} value={v || ""} onChange={(e) => set(f.id, e.target.value)}><option value="">—</option><option>Yes</option><option>No</option></select></label>;
    if (f.type === "consent") return <label key={f.id} className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={!!v} onChange={(e) => set(f.id, e.target.checked)} /><span>{f.label} <span className="text-muted-foreground">(tick only when THEY said yes)</span></span></label>;
    if (f.type === "scale") return <label key={f.id} className="block">{label}<select className={input} value={v || ""} onChange={(e) => set(f.id, e.target.value)}><option value="">—</option>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}</select></label>;
    const type = f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.type === "date" ? "date" : f.type === "number" || f.type === "currency" ? "number" : "text";
    return <label key={f.id} className="block">{label}<input type={type} className={input} value={v || ""} onChange={(e) => set(f.id, e.target.value)} /></label>;
  };

  return (
    <>
      {!hideTrigger && <Button size="sm" variant="outline" className="text-xs h-7 border-white/15 bg-transparent text-white/80" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        <FileText className="h-3.5 w-3.5 mr-1" /> Fill a form
      </Button>}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setForm(null); }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
          <DialogHeader><DialogTitle>{form ? form.title : "Fill a form for this prospect"}</DialogTitle></DialogHeader>
          {!form ? (
            forms.length ? <div className="space-y-2">{forms.map((f) => <Button key={f.id} variant="outline" className="w-full justify-start" onClick={() => pick(f)}>{f.title}</Button>)}</div>
              : <p className="text-sm text-muted-foreground">No forms switched on yet. A manager can turn them on in Forms.</p>
          ) : (
            <div className="space-y-3 text-sm">
              {hasAudiences(form.fields || []) && (
                <div className="flex gap-2 text-xs">
                  {(["firm", "candidate"] as const).map((k) => (
                    <Button key={k} size="sm" variant={a[AUDIENCE_KEY] === k ? "default" : "outline"} className="h-7 text-xs" onClick={() => set(AUDIENCE_KEY, k)}>{k === "firm" ? "Hiring firm" : "Advisor"}</Button>
                  ))}
                </div>
              )}
              {fieldsFor(form.fields || [], a[AUDIENCE_KEY]).filter((x) => !x.autoOnly || (a[x.id] != null && a[x.id] !== "")).map(field)}
              <div className="rounded-md border p-3 space-y-2">
                <label className="block text-xs">How they agreed / how you filled it *
                  <select className={input} value={method || ""} onChange={(e) => setMethod((e.target.value || null) as FillMethod | null)}>
                    <option value="">—</option>
                    {FILL_METHODS.map((m) => <option key={m.k} value={m.k}>{m.l}</option>)}
                  </select>
                </label>
                {(method === "recorded_call" || method === "video_meeting") && <label className="block text-xs">Recording (link or call ID){form.kind === "soa" ? " *" : ""}<input className={input} value={rec} onChange={(e) => setRec(e.target.value)} /></label>}
                {form.kind === "soa" && <label className="block text-xs">When they agreed *<input type="datetime-local" className={input} value={agreedAt} onChange={(e) => setAgreedAt(e.target.value)} /></label>}
                {form.kind === "soa" && <p className="text-[11px] text-muted-foreground">Medicare: the beneficiary (or their authorized representative) must agree themselves, before the sales meeting. Keep the recording 6 years (CMS, from Oct 1 2026; a transcript can stand in for years 4–6).</p>}
              </div>
              <div className="flex gap-2">
                <Button disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button>
                <Button variant="outline" onClick={() => setForm(null)}>Back</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
